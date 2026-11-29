#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# validate-cloud-provider.sh — Real-provider validation runner (issue #2)
#
# Validates the deterministic pipeline against REAL cloud providers, not
# just the credential-free `local` stack.  Three built-in worked examples
# live under example/terraform-cloud/:
#
#   * hetzner      — Hetzner Cloud  (labels = map, carries tag values)
#   * digitalocean — DigitalOcean    (tags = list of strings, values NOT carried)
#   * proxmox      — Proxmox VE     (file resource has no tags attr at all;
#                                    VM tags = list of strings)
#
# Any other stack directory can be validated with --stack, and a whole tree
# of external stacks (e.g. a local clone of Backstage-Infrastructure-Ordering,
# whose generated Terraform examples use the private `develapp` provider)
# with --matrix <root>.
#
# Credential posture (HARD REQUIREMENT, see docs/cloud-validation/index.md):
#   * This script NEVER reads, stores, forwards or prints credentials.
#   * Tokens are supplied by the user through provider-standard environment
#     variables (TF_VAR_hcloud_token, TF_VAR_do_token, TF_VAR_pve_api_token)
#     and are consumed only by terraform itself during `terraform plan`.
#   * `--skip-plan` runs everything that needs no credentials: fmt-check,
#     init, validate, terraform-docs.  CI uses this mode.
#
# Outputs a findings report under docs/generated/cloud-validation/ —
# git-ignored, never committed.  Divergences (e.g. FINOPS-001 vs Hetzner
# labels, issue #71) are FINDINGS to file, not failures to hide.
#
# Exit codes: 0 = completed (collect mode); 1 = --gate tripped
# (OPA denial or hard stage failure); 2 = usage/tool error.
# ---------------------------------------------------------------------------

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXAMPLE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
POLICY_DIR="${EXAMPLE_DIR}/policies/terraform"
STACKS_DIR="${EXAMPLE_DIR}/terraform-cloud"
REPORT_BASE_DEFAULT="${EXAMPLE_DIR}/docs/generated/cloud-validation"

# OPA policy packages shipped by the pipeline.  The first four are wired
# into the CI gate (.github/workflows/docs-pipeline.yml, job 7); the rest
# ship as policies with unit tests and are evaluated here for completeness.
OPA_PACKAGES_ALL=(finops security iam network tls https dora nis2 supply_chain)
OPA_PACKAGES_CI=(finops security iam network)

# ---------------------------------------------------------------------------
# usage / argument parsing
# ---------------------------------------------------------------------------

usage() {
  cat <<'EOF'
validate-cloud-provider.sh — real-provider validation runner (issue #2)

Usage:
  validate-cloud-provider.sh [OPTIONS]

Modes (mutually exclusive):
  (default)             Validate the built-in Hetzner stack
                        (example/terraform-cloud/hetzner).
  --stack <dir>         Validate one stack directory (repo-relative or
                        absolute), e.g. --stack example/terraform-cloud/proxmox
                        or --stack /path/to/other/repo/infra/terraform/examples/flow-x.
  --all                 Validate every built-in stack under
                        example/terraform-cloud/ and aggregate a matrix report.
  --matrix <root>      Validate every subdirectory of <root> that contains
                        *.tf files (e.g. a local clone of another repo's
                        generated Terraform examples).  Each stack is copied
                        to a temporary workspace first, so the source tree is
                        never polluted with .terraform/, lock files or plan
                        files.

Options:
  --skip-plan           Skip `terraform plan` and the OPA evaluation stages
                        (credential-free run: fmt-check, init, validate,
                        terraform-docs).  This is what CI runs.
  --gate                Gate mode: exit 1 on any OPA denial or hard stage
                        failure, like the CI compliance gate.  Default is
                        collect mode: record everything, exit 0, report.
  --report-dir <dir>    Override the report output directory (default:
                        example/docs/generated/cloud-validation).
  -h, --help            Show this help.

Required tools: terraform (>= 1.5).  Optional: opa (v0.69.0), terraform-docs
(v0.19.0) — when absent the corresponding stages are recorded as SKIPPED.

Credentials: export provider tokens (TF_VAR_hcloud_token, TF_VAR_do_token,
TF_VAR_pve_api_token, ...) BEFORE running.  This script never touches them;
terraform does, and only during `terraform plan`.
EOF
}

MODE="default"
STACK_ARG=""
MATRIX_ROOT=""
SKIP_PLAN=0
GATE=0
REPORT_BASE="${REPORT_BASE_DEFAULT}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --stack)      MODE="stack";  STACK_ARG="${2:-}";  shift 2 ;;
    --all)        MODE="matrix";  MATRIX_ROOT="${STACKS_DIR}"; shift ;;
    --matrix)     MODE="matrix";  MATRIX_ROOT="${2:-}"; shift 2 ;;
    --skip-plan)  SKIP_PLAN=1; shift ;;
    --gate)       GATE=1; shift ;;
    --report-dir) REPORT_BASE="${2:-}"; shift 2 ;;
    -h|--help)    usage; exit 0 ;;
    *)            echo "ERROR: unknown argument '${1}'" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ -z "${REPORT_BASE}" ]]; then
  echo "ERROR: --report-dir requires a value" >&2
  exit 2
fi
if [[ "${MODE}" == "stack" && -z "${STACK_ARG}" ]]; then
  echo "ERROR: --stack requires a directory argument" >&2
  exit 2
fi
if [[ "${MODE}" == "matrix" && -z "${MATRIX_ROOT}" ]]; then
  echo "ERROR: --matrix requires a root directory argument" >&2
  exit 2
fi

# ---------------------------------------------------------------------------
# tool availability
# ---------------------------------------------------------------------------

if ! command -v terraform > /dev/null 2>&1; then
  echo "ERROR: terraform is required but not on PATH." >&2
  exit 2
fi
HAVE_OPA=1
command -v opa > /dev/null 2>&1 || HAVE_OPA=0
HAVE_TFDOCS=1
command -v terraform-docs > /dev/null 2>&1 || HAVE_TFDOCS=0

TF_VERSION="$(terraform version 2>/dev/null | head -1)"
OPA_VERSION="$(opa version 2>/dev/null | grep '^Version' | head -1 || true)"
TFDOCS_VERSION="$(terraform-docs version 2>/dev/null | head -1 || true)"

# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

RUN_ID="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

log()  { echo "[cloud-validation] $*"; }
warn() { echo "[cloud-validation] WARN: $*" >&2; }

# sanitize a path into a flat, filesystem-safe report name
flat_name() {
  echo "$1" | sed -e 's#^/##' -e 's#[/.]#_#g'
}

# resolve a user-supplied directory argument (absolute, or repo-relative)
resolve_dir() {
  local d="$1"
  if [[ -d "${d}" ]]; then
    (cd "${d}" && pwd)
  elif [[ -d "${EXAMPLE_DIR}/../${d}" ]]; then
    (cd "${EXAMPLE_DIR}/../${d}" && pwd)
  else
    echo ""
  fi
}

# ---------------------------------------------------------------------------
# single-stack validation
# ---------------------------------------------------------------------------

# validate_stack <stack_dir> <report_dir> <label>
# Writes <report_dir>/findings.md.  Sets globals:
#   STACK_RESULT       pass | fail | denials | missing
#   STACK_OPA_DENIALS  total denials across all 9 OPA packages
validate_stack() {
  local stack_abs report_dir label
  stack_abs="$(resolve_dir "$1")"
  report_dir="$2"
  label="$3"

  STACK_RESULT="missing"
  STACK_OPA_DENIALS=0
  if [[ -z "${stack_abs}" ]] || ! ls "${stack_abs}"/*.tf > /dev/null 2>&1; then
    log "SKIP '${label}': no stack directory with *.tf files at '$1'"
    return
  fi

  mkdir -p "${report_dir}"
  local report="${report_dir}/findings.md"
  local work
  work="$(mktemp -d)"
  # Copy the stack to a temp workspace so init/validate/plan never pollute
  # the source tree (critical for --matrix over another repository).
  cp -R "${stack_abs}/." "${work}/"

  # Convention used by the CI pipeline itself (docs-pipeline.yml, job 7):
  # when a stack ships terraform.tfvars.example and no terraform.tfvars,
  # plan against the example values.  This happens in the TEMP WORKSPACE
  # only — the source tree is never modified.
  if [[ -f "${work}/terraform.tfvars.example" && ! -f "${work}/terraform.tfvars" ]]; then
    cp "${work}/terraform.tfvars.example" "${work}/terraform.tfvars"
  fi

  local fmt_rc=0 init_rc=0 val_rc=0 plan_rc=0 docs_rc=0
  local opa_denials=0 opa_missing=0
  local stage_rows="" fail_detail="" opa_rows="" plan_note=""

  row() { # row <stage> <status> <detail>
    stage_rows="${stage_rows}| $1 | $2 | $3 |
"
  }

  log "Validating '${label}' (${stack_abs})"

  # -- Stage 1: terraform fmt -check (on the SOURCE tree; read-only) -------
  if terraform fmt -check -recursive "${stack_abs}" > /dev/null 2>&1; then
    row "terraform fmt -check" "PASS" "canonical formatting"
  else
    row "terraform fmt -check" "FAIL" "run 'terraform fmt' in the stack"
    fmt_rc=1
  fi

  # -- Stage 2: terraform init (in the temp workspace) ----------------------
  if (cd "${work}" && terraform init -input=false -no-color) > "${work}/.init.log" 2>&1; then
    row "terraform init" "PASS" "providers resolved"
  else
    init_rc=1
    row "terraform init" "FAIL" "$(tail -n 2 "${work}/.init.log" | tr '\n' ' ' | cut -c1-120)"
    fail_detail="${fail_detail}### terraform init — output tail
\`\`\`
$(tail -n 20 "${work}/.init.log")
\`\`\`
"
  fi

  # -- Stage 3: terraform validate (schema check, credential-free) ---------
  if [[ ${init_rc} -ne 0 ]]; then
    row "terraform validate" "SKIP" "init failed"
  elif (cd "${work}" && terraform validate -no-color) > "${work}/.validate.log" 2>&1; then
    row "terraform validate" "PASS" "provider schemas satisfied"
  else
    val_rc=1
    row "terraform validate" "FAIL" "see failure detail"
    fail_detail="${fail_detail}### terraform validate — output tail
\`\`\`
$(tail -n 20 "${work}/.validate.log")
\`\`\`
"
  fi

  # -- Stage 4: terraform plan (needs credentials) -------------------------
  if [[ ${SKIP_PLAN} -eq 1 ]]; then
    row "terraform plan" "SKIP" "--skip-plan (credential-free run)"
    row "OPA evaluation" "SKIP" "requires a plan"
  elif [[ ${init_rc} -ne 0 || ${val_rc} -ne 0 ]]; then
    row "terraform plan" "SKIP" "init/validate failed"
    row "OPA evaluation" "SKIP" "requires a plan"
  elif (cd "${work}" && terraform plan -input=false -no-color -lock=false -out=plan.bin) > "${work}/.plan.log" 2>&1; then
    (cd "${work}" && terraform show -json plan.bin) > "${report_dir}/plan.json" 2> "${work}/.show.log"
    row "terraform plan" "PASS" "real provider plan produced"
    plan_rc=0

    # -- Stage 5: OPA evaluation against the real plan JSON ---------------
    if [[ ${HAVE_OPA} -eq 1 ]]; then
      for pkg in "${OPA_PACKAGES_ALL[@]}"; do
        local count gated="" detail
        count="$(opa eval \
          --data "${POLICY_DIR}" \
          --input "${report_dir}/plan.json" \
          --format raw \
          "count(data.terraform.${pkg}.deny)" 2>/dev/null || echo "0")"
        count="${count//[!0-9]/}"
        count="${count:-0}"
        opa_denials=$((opa_denials + count))
        for g in "${OPA_PACKAGES_CI[@]}"; do
          [[ "${g}" == "${pkg}" ]] && gated=" (CI-gated)"
        done
        if [[ "${count}" -gt 0 ]]; then
          opa_rows="${opa_rows}| terraform.${pkg}${gated} | **${count}** |
"
          detail="$(opa eval \
            --data "${POLICY_DIR}" \
            --input "${report_dir}/plan.json" \
            --format pretty \
            "data.terraform.${pkg}.deny" 2>/dev/null || true)"
          fail_detail="${fail_detail}#### OPA terraform.${pkg} — denials
\`\`\`
${detail}
\`\`\`
"
        else
          opa_rows="${opa_rows}| terraform.${pkg}${gated} | 0 |
"
        fi
      done
      if [[ ${opa_denials} -gt 0 ]]; then
        row "OPA evaluation (9 packages)" "DENY" "${opa_denials} denial(s) recorded"
      else
        row "OPA evaluation (9 packages)" "PASS" "0 denials"
      fi
    else
      opa_missing=1
      row "OPA evaluation" "SKIP" "opa not on PATH (pin v0.69.0, see docs-pipeline.yml)"
    fi
  else
    plan_rc=1
    plan_note="$(grep -i -m1 -E 'token|credential|auth|unauthorized|40[13]|api' "${work}/.plan.log" | cut -c1-140 || true)"
    if [[ -n "${plan_note}" ]]; then
      plan_note="likely credential related: ${plan_note}"
    fi
    row "terraform plan" "FAIL" "${plan_note:-see failure detail}"
    row "OPA evaluation" "SKIP" "plan failed"
    fail_detail="${fail_detail}### terraform plan — output tail
\`\`\`
$(tail -n 25 "${work}/.plan.log")
\`\`\`
"
  fi

  # -- Stage 6: terraform-docs (static; on the SOURCE tree) ------------------
  if [[ ${HAVE_TFDOCS} -eq 1 ]]; then
    if terraform-docs markdown table "${stack_abs}" > "${report_dir}/terraform-readme.md" 2> "${work}/.tfdocs.log"; then
      row "terraform-docs" "PASS" "Inputs/Outputs tables generated"
    else
      docs_rc=1
      row "terraform-docs" "FAIL" "$(tail -n 2 "${work}/.tfdocs.log" | tr '\n' ' ' | cut -c1-120)"
    fi
  else
    row "terraform-docs" "SKIP" "terraform-docs not on PATH (pin v0.19.0)"
  fi

  # -- Assemble the per-stack findings report -------------------------------
  {
    echo "# Cloud validation findings — ${label}"
    echo
    echo "| Field | Value |"
    echo "|-------|-------|"
    echo "| Stack | \`${stack_abs}\` |"
    echo "| Run | ${RUN_ID} |"
    echo "| Terraform | ${TF_VERSION} |"
    [[ -n "${OPA_VERSION}" ]] && echo "| OPA | ${OPA_VERSION} |"
    [[ -n "${TFDOCS_VERSION}" ]] && echo "| terraform-docs | ${TFDOCS_VERSION} |"
    echo "| Mode | $( [[ ${GATE} -eq 1 ]] && echo gate || echo collect )$( [[ ${SKIP_PLAN} -eq 1 ]] && echo ', --skip-plan' ) |"
    echo
    echo "## Stage results"
    echo
    echo "| Stage | Result | Detail |"
    echo "|-------|--------|--------|"
    echo "${stage_rows}"
    if [[ -n "${opa_rows}" ]]; then
      echo "### OPA policy evaluation — real plan JSON"
      echo
      echo "| Policy package | Denials |"
      echo "|----------------|---------|"
      echo "${opa_rows}"
    fi
    if [[ -n "${fail_detail}" ]]; then
      echo "## Failure detail"
      echo
      echo "${fail_detail}"
    fi
    echo "## Interpretation"
    echo
    echo "PASS = the pipeline stage works against this real provider."
    echo "A recorded OPA DENY on a compliant-by-design stack is a finding"
    echo "against the POLICY, not against the stack — record it using"
    echo "docs/cloud-validation/findings-template.md (worked example: issue #71)."
    echo
    echo "Generated by example/scripts/validate-cloud-provider.sh — do not commit."
  } > "${report}"

  rm -rf "${work}"

  # A plan that cannot run (e.g. no credentials exported) is a stage
  # failure: recorded honestly, never silently upgraded to "pass".
  if [[ ${init_rc} -ne 0 || ${val_rc} -ne 0 || ${fmt_rc} -ne 0 || ${docs_rc} -ne 0 || ${plan_rc} -ne 0 ]]; then
    STACK_RESULT="fail"
  elif [[ ${opa_denials} -gt 0 ]]; then
    STACK_RESULT="denials"
  elif [[ ${opa_missing} -eq 1 || ${SKIP_PLAN} -eq 1 ]]; then
    STACK_RESULT="partial"
  else
    STACK_RESULT="pass"
  fi
  STACK_OPA_DENIALS="${opa_denials}"
}

# ---------------------------------------------------------------------------
# stack collection
# ---------------------------------------------------------------------------

declare -a STACK_PATHS=()
declare -a STACK_LABELS=()

add_stack() { # add_stack <dir> <label>
  STACK_PATHS+=("$1")
  STACK_LABELS+=("$2")
}

case "${MODE}" in
  default)
    add_stack "${STACKS_DIR}/hetzner" "hetzner"
    ;;
  stack)
    resolved="$(resolve_dir "${STACK_ARG}")"
    if [[ -z "${resolved}" ]]; then
      echo "ERROR: stack directory not found: ${STACK_ARG}" >&2
      exit 2
    fi
    add_stack "${resolved}" "$(basename "${resolved}")"
    ;;
  matrix)
    resolved="$(resolve_dir "${MATRIX_ROOT}")"
    if [[ -z "${resolved}" ]]; then
      echo "ERROR: matrix root not found: ${MATRIX_ROOT}" >&2
      exit 2
    fi
    for d in "${resolved}"/*/; do
      [[ -d "${d}" ]] || continue
      if ls "${d}"*.tf > /dev/null 2>&1; then
        add_stack "${d%/}" "$(basename "${d}")"
      fi
    done
    if [[ ${#STACK_PATHS[@]} -eq 0 ]]; then
      echo "ERROR: no subdirectories with *.tf files under ${resolved}" >&2
      exit 2
    fi
    log "Matrix mode: ${#STACK_PATHS[@]} stacks under ${resolved}"
    ;;
esac

# ---------------------------------------------------------------------------
# run + aggregate
# ---------------------------------------------------------------------------

# Report layout (per-stack reports always live in a per-stack directory,
# the aggregate one level above them):
#   single modes (default/stack)  -> <base>/<label>/findings.md
#                                    + <base>/findings.md (aggregate)
#   matrix modes (--all/--matrix) -> <base>/matrix/<root-name>/<label>/findings.md
#                                    + <base>/matrix/<root-name>/matrix.md
AGG_DIR="${REPORT_BASE}"
if [[ "${MODE}" == "matrix" ]]; then
  AGG_DIR="${REPORT_BASE}/matrix/$(basename "${resolved}")"
fi

declare -a RESULTS=()
declare -a DENIALS=()
TOTAL_DENIALS=0
FAILED=0
PASSED=0
PARTIAL=0

log "Report directory: ${AGG_DIR}"
log "Tools: terraform ${TF_VERSION}; opa $([[ ${HAVE_OPA} -eq 1 ]] && echo present || echo MISSING); terraform-docs $([[ ${HAVE_TFDOCS} -eq 1 ]] && echo present || echo MISSING)"
[[ ${SKIP_PLAN} -eq 1 ]] && log "Credential-free run (--skip-plan): plan + OPA stages skipped"
[[ ${HAVE_OPA} -eq 0 ]] && warn "opa not found — OPA stages will be recorded as SKIPPED"
[[ ${HAVE_TFDOCS} -eq 0 ]] && warn "terraform-docs not found — terraform-docs stages will be recorded as SKIPPED"

for i in "${!STACK_PATHS[@]}"; do
  dir="${STACK_PATHS[$i]}"
  label="${STACK_LABELS[$i]}"
  rdir="${AGG_DIR}/${label}"
  validate_stack "${dir}" "${rdir}" "${label}"
  RESULTS+=("${STACK_RESULT}")
  DENIALS+=("${STACK_OPA_DENIALS}")
  TOTAL_DENIALS=$((TOTAL_DENIALS + STACK_OPA_DENIALS))
  case "${STACK_RESULT}" in
    pass)        PASSED=$((PASSED + 1)) ;;
    partial)     PARTIAL=$((PARTIAL + 1)) ;;
    *)           FAILED=$((FAILED + 1)) ;;
  esac
  log "  -> ${label}: ${STACK_RESULT} (OPA denials: ${STACK_OPA_DENIALS})"
done

# ---------------------------------------------------------------------------
# aggregate report
# ---------------------------------------------------------------------------

MATRIX_FILE="${AGG_DIR}/$( [[ "${MODE}" == "matrix" ]] && echo matrix.md || echo findings.md )"
{
  echo "# Real-provider validation report"
  echo
  echo "| Field | Value |"
  echo "|-------|-------|"
  echo "| Run | ${RUN_ID} |"
  echo "| Mode | ${MODE}$( [[ ${SKIP_PLAN} -eq 1 ]] && echo ' (--skip-plan)' )$( [[ ${GATE} -eq 1 ]] && echo ' (gate)' ) |"
  echo "| Stacks | ${#STACK_PATHS[@]} |"
  echo "| Terraform | ${TF_VERSION} |"
  echo "| OPA | $([[ ${HAVE_OPA} -eq 1 ]] && echo "${OPA_VERSION:-present}" || echo MISSING) |"
  echo "| terraform-docs | $([[ ${HAVE_TFDOCS} -eq 1 ]] && echo "${TFDOCS_VERSION:-present}" || echo MISSING) |"
  echo
  echo "## Per-stack results"
  echo
  echo "| Stack | Result | OPA denials | Report |"
  echo "|-------|--------|-------------|--------|"
  for i in "${!STACK_PATHS[@]}"; do
    label="${STACK_LABELS[$i]}"
    link="[findings.md](./${label}/findings.md)"
    echo "| ${label} | ${RESULTS[$i]} | ${DENIALS[$i]} | ${link} |"
  done
  echo
  echo "## Summary"
  echo
  echo "* Stacks evaluated: ${#STACK_PATHS[@]}"
  echo "* Pipeline-clean stacks (all stages PASS): ${PASSED}"
  echo "* Partially validated (stages skipped: no opa/plan): ${PARTIAL}"
  echo "* Stacks with stage failures or policy denials: ${FAILED}"
  echo "* Total OPA denials recorded: ${TOTAL_DENIALS}"
  echo
  echo "Divergences between provider schemas and the OPA policies are"
  echo "FINDINGS, not test failures.  Record them with"
  echo "docs/cloud-validation/findings-template.md (worked example: issue #71)."
  echo
  echo "Generated by example/scripts/validate-cloud-provider.sh — do not commit."
} > "${MATRIX_FILE}"

log "Done. ${PASSED}/${#STACK_PATHS[@]} stacks clean, ${TOTAL_DENIALS} OPA denials recorded."
log "Aggregate report: ${MATRIX_FILE}"

if [[ ${GATE} -eq 1 ]]; then
  if [[ ${TOTAL_DENIALS} -gt 0 || ${FAILED} -gt 0 ]]; then
    log "GATE: failing (denials or stage failures present)."
    exit 1
  fi
  log "GATE: passed."
fi
exit 0
