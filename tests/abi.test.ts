import test from "node:test";
import assert from "node:assert/strict";

import {
  encodeArgs,
  encodeCall,
  findFunction,
  lookupSelector,
  parseAbi,
  signatureOf,
} from "../src/abi.ts";

const ABI_TEXT = JSON.stringify([
  {
    type: "function",
    name: "transfer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "label",
    inputs: [
      { name: "tag", type: "string" },
      { name: "note", type: "string" },
    ],
    outputs: [],
  },
  { type: "event", name: "Transfer", inputs: [] },
]);

const word = (hex: string): string => hex.padStart(64, "0");

test("parses function entries only", () => {
  const abi = parseAbi(ABI_TEXT);
  assert.equal(abi.length, 2);
  assert.equal(signatureOf(abi[0]), "transfer(address,uint256)");
});

test("encodes a transfer call with the table selector", () => {
  const abi = parseAbi(ABI_TEXT);
  const call = encodeCall(findFunction(abi, "transfer"), [
    "0x1111111111111111111111111111111111111111",
    "100",
  ]);
  assert.equal(call.selector, "0xa9059cbb");
  assert.equal(call.calldata, "0xa9059cbb" + word("1".repeat(40)) + word("64"));
});

test("lays out dynamic strings with offsets", () => {
  const entry = findFunction(parseAbi(ABI_TEXT), "label");
  const encoded = encodeArgs(entry.inputs ?? [], ["hi", "there"]);
  assert.equal(encoded.slice(0, 64), word("40"));
  assert.equal(encoded.slice(64, 128), word("80"));
  assert.equal(encoded.slice(128, 192), word("2"));
  assert.equal(encoded.slice(192, 256), "6869".padEnd(64, "0"));
});

test("selector table knows the usual token calls", () => {
  assert.equal(lookupSelector("balanceOf(address)"), "70a08231");
  assert.equal(lookupSelector("withdraw(uint256)"), undefined);
});

test("rejects the wrong number of arguments", () => {
  const entry = findFunction(parseAbi(ABI_TEXT), "transfer");
  assert.throws(() => encodeCall(entry, ["100"]), /expected 2 arguments/);
});

test("rejects a function missing from the ABI", () => {
  assert.throws(() => findFunction(parseAbi(ABI_TEXT), "mint"), /no function named mint/);
});
