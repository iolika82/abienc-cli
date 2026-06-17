export interface AbiInput {
  name: string;
  type: string;
}

export interface AbiEntry {
  type: string;
  name?: string;
  inputs?: AbiInput[];
  stateMutability?: string;
}

export interface EncodedCall {
  signature: string;
  selector: string;
  calldata: string;
}

const WORD = 64;

const SELECTOR_TABLE: Record<string, string> = {
  "transfer(address,uint256)": "a9059cbb",
  "approve(address,uint256)": "095ea7b3",
  "transferFrom(address,address,uint256)": "23b872dd",
  "balanceOf(address)": "70a08231",
  "totalSupply()": "18160ddd",
  "allowance(address,address)": "dd62ed3e",
  "ownerOf(uint256)": "6352211e",
  "safeTransferFrom(address,address,uint256)": "42842e0e",
};

export function lookupSelector(signature: string): string | undefined {
  return SELECTOR_TABLE[signature.replace(/\s+/g, "")];
}

export function parseAbi(text: string): AbiEntry[] {
  const parsed: unknown = JSON.parse(text);
  if (!Array.isArray(parsed)) {
    throw new Error("ABI file must contain a JSON array");
  }
  const entries: AbiEntry[] = [];
  for (const item of parsed) {
    if (item === null || typeof item !== "object") {
      throw new Error("ABI entry is not an object");
    }
    const entry = item as AbiEntry;
    if (entry.type === "function") {
      entries.push(entry);
    }
  }
  return entries;
}

export function findFunction(abi: AbiEntry[], name: string): AbiEntry {
  const matches = abi.filter((entry) => entry.name === name);
  if (matches.length === 0) {
    throw new Error(`no function named ${name} in the ABI`);
  }
  if (matches.length > 1) {
    throw new Error(`function ${name} appears more than once in the ABI`);
  }
  return matches[0];
}

export function signatureOf(entry: AbiEntry): string {
  const inputs = entry.inputs ?? [];
  return `${entry.name ?? ""}(${inputs.map((input) => input.type).join(",")})`;
}

function stripHex(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith("0x") || trimmed.startsWith("0X") ? trimmed.slice(2) : trimmed;
}

function padWord(hex: string): string {
  if (hex.length > WORD) {
    throw new Error(`value is wider than one word: ${hex}`);
  }
  return hex.padStart(WORD, "0");
}

function hexBytes(value: string): string {
  const hex = stripHex(value).toLowerCase();
  if (!/^([0-9a-f]{2})*$/.test(hex)) {
    throw new Error(`not a hex byte string: ${value}`);
  }
  return hex;
}

function widthOf(digits: string, type: string): number {
  const bits = digits === "" ? 256 : Number(digits);
  if (bits < 8 || bits > 256 || bits % 8 !== 0) {
    throw new Error(`bad integer width: ${type}`);
  }
  return bits;
}

function encodeUint(value: string, bits: number): string {
  const parsed = BigInt(value.trim());
  if (parsed < 0n) {
    throw new Error(`unsigned value cannot be negative: ${value}`);
  }
  if (parsed >= 1n << BigInt(bits)) {
    throw new Error(`value ${value} does not fit in uint${bits}`);
  }
  return padWord(parsed.toString(16));
}

function encodeInt(value: string, bits: number): string {
  const parsed = BigInt(value.trim());
  const limit = 1n << BigInt(bits - 1);
  if (parsed < -limit || parsed >= limit) {
    throw new Error(`value ${value} does not fit in int${bits}`);
  }
  const raw = parsed < 0n ? (1n << 256n) + parsed : parsed;
  return raw.toString(16).padStart(WORD, "0");
}

function encodeAddress(value: string): string {
  const hex = stripHex(value).toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(hex)) {
    throw new Error(`invalid address: ${value}`);
  }
  return padWord(hex);
}

function encodeBool(value: string): string {
  const normalised = value.trim().toLowerCase();
  if (normalised === "true" || normalised === "1") {
    return padWord("1");
  }
  if (normalised === "false" || normalised === "0") {
    return padWord("0");
  }
  throw new Error(`invalid boolean: ${value}`);
}

function encodeFixedBytes(value: string, size: number): string {
  const hex = hexBytes(value);
  if (hex.length > size * 2) {
    throw new Error(`bytes${size} got ${hex.length / 2} bytes`);
  }
  return hex.padEnd(WORD, "0");
}

function encodeLengthPrefixed(hex: string): string {
  const body = hex.padEnd(Math.ceil(hex.length / WORD) * WORD, "0");
  return padWord((hex.length / 2).toString(16)) + body;
}

function encodeValue(type: string, value: string): string {
  const uintMatch = /^uint(\d*)$/.exec(type);
  if (uintMatch) {
    return encodeUint(value, widthOf(uintMatch[1], type));
  }
  const intMatch = /^int(\d*)$/.exec(type);
  if (intMatch) {
    return encodeInt(value, widthOf(intMatch[1], type));
  }
  const bytesMatch = /^bytes(\d+)$/.exec(type);
  if (bytesMatch) {
    return encodeFixedBytes(value, Number(bytesMatch[1]));
  }
  if (type === "address") {
    return encodeAddress(value);
  }
  if (type === "bool") {
    return encodeBool(value);
  }
  if (type === "bytes") {
    return encodeLengthPrefixed(hexBytes(value));
  }
  if (type === "string") {
    return encodeLengthPrefixed(Buffer.from(value, "utf8").toString("hex"));
  }
  throw new Error(`unsupported type: ${type}`);
}

export function isDynamic(type: string): boolean {
  return type === "bytes" || type === "string";
}

export function encodeArgs(inputs: AbiInput[], values: string[]): string {
  if (inputs.length !== values.length) {
    throw new Error(`expected ${inputs.length} arguments, received ${values.length}`);
  }
  const heads: string[] = [];
  const tails: string[] = [];
  const headSize = inputs.length * 32;
  for (let index = 0; index < inputs.length; index += 1) {
    const type = inputs[index].type;
    if (!isDynamic(type)) {
      heads.push(encodeValue(type, values[index]));
      continue;
    }
    const tail = encodeValue(type, values[index]);
    const offset = headSize + tails.join("").length / 2;
    heads.push(padWord(offset.toString(16)));
    tails.push(tail);
  }
  return heads.join("") + tails.join("");
}

export function encodeCall(
  entry: AbiEntry,
  values: string[],
  selectorOverride?: string,
): EncodedCall {
  const signature = signatureOf(entry);
  const selector = selectorOverride ?? lookupSelector(signature);
  if (!selector) {
    throw new Error(`no selector for ${signature}; pass --selector 0x........`);
  }
  const clean = stripHex(selector).toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(clean)) {
    throw new Error(`selector must be four bytes: ${selector}`);
  }
  const args = encodeArgs(entry.inputs ?? [], values);
  return { signature, selector: `0x${clean}`, calldata: `0x${clean}${args}` };
}
