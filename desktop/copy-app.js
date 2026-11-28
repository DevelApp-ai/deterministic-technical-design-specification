/*
 * Stages the browser bundle (../app) into desktop/app so electron-builder can
 * package one codebase. The wrapper never duplicates app logic.
 */
'use strict';
var fs = require('fs');
var path = require('path');
var src = path.join(__dirname, '..', 'app');
var dst = path.join(__dirname, 'app');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('Staged app/ into desktop/app for packaging.');
