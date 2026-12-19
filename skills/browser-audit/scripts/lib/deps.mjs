import { createRequire } from 'node:module';
import path from 'node:path';

if (!process.env.CLAUDIT_DEPS) throw new Error('Run this through scripts/bs, which installs the packages it needs.');
const require = createRequire(path.join(process.env.CLAUDIT_DEPS, 'package.json'));

export const sharp = require('sharp');
export const { Builder, Key } = require('selenium-webdriver');
export const chrome = require('selenium-webdriver/chrome');
