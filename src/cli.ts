#!/usr/bin/env node
import { readFileSync } from "node:fs";

import { encodeCall, findFunction, parseAbi } from "./abi.ts";

interface CliOptions {
  abiPath: string;
  functionName: string;
  args: string[];
  selector?: string;
  json: boolean;
}

const USAGE = [
  "usage: abienc <abi.json> <function> --args <csv> [--selector 0x........] [--json]",
  "",
  "  --args      comma separated argument list in ABI order",
  "  --selector  four byte selector, overrides the built-in table",
  "  --json      print a JSON object instead of two lines",
].join("\n");

function splitList(value: string): string[] {
  if (value.trim() === "") {
    return [];
  }
  return value.split(",").map((item) => item.trim());
}

export function parseArgv(argv: string[]): CliOptions | null {
  const positional: string[] = [];
  const options: CliOptions = { abiPath: "", functionName: "", args: [], json: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--help" || token === "-h") {
      return null;
    }
    if (token === "--json") {
      options.json = true;
      continue;
    }
    if (token === "--args" || token === "--selector") {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new Error(`${token} needs a value`);
      }
      if (token === "--args") {
        options.args = splitList(value);
      } else {
        options.selector = value;
      }
      index += 1;
      continue;
    }
    positional.push(token);
  }
  if (positional.length !== 2) {
    throw new Error("expected an ABI path and a function name");
  }
  options.abiPath = positional[0];
  options.functionName = positional[1];
  return options;
}

export function main(argv: string[]): number {
  let options: CliOptions | null;
  try {
    options = parseArgv(argv);
  } catch (error) {
    console.error((error as Error).message);
    console.error(USAGE);
    return 2;
  }
  if (options === null) {
    console.log(USAGE);
    return 0;
  }
  try {
    const abi = parseAbi(readFileSync(options.abiPath, "utf8"));
    const entry = findFunction(abi, options.functionName);
    const call = encodeCall(entry, options.args, options.selector);
    if (options.json) {
      console.log(JSON.stringify(call));
    } else {
      console.log(`selector ${call.selector}`);
      console.log(`calldata ${call.calldata}`);
    }
    return 0;
  } catch (error) {
    console.error((error as Error).message);
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
