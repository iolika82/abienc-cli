# abienc-cli

Turns a JSON ABI plus a comma separated argument list into EVM calldata. Pick a
function, hand over the values in ABI order, get back a `0x` string you can drop
into a transaction. Only Node built-ins are used, so there is nothing to install
besides a recent Node 22.

## Quick start

```sh
git clone https://github.com/iolika82/abienc-cli
cd abienc-cli
node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x1111111111111111111111111111111111111111,100
```

```text
selector 0xa9059cbb
calldata 0xa9059cbb00000000000000000000000011111111111111111111111111111111111111110000000000000000000000000000000000000000000000000000000000000064
```

## Flags

| Flag | Value | Notes |
| --- | --- | --- |
| `<abi>` | path | first positional, a JSON array of ABI entries |
| `<function>` | name | second positional, must appear once in the ABI |
| `--args` | csv | one value per input, in ABI order |
| `--selector` | hex | four byte selector, overrides the built-in table |
| `--json` | none | print one JSON object instead of two lines |
| `--help` | none | print the usage summary |

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | calldata printed |
| 1 | bad ABI, bad argument, or unknown function |
| 2 | missing or malformed command line flags |

## Selectors

The built-in table covers the usual token calls: `transfer`, `approve`,
`transferFrom`, `balanceOf`, `totalSupply`, `allowance`, `ownerOf`, and
`safeTransferFrom`. Everything else needs an explicit selector.

```sh
node --experimental-strip-types src/cli.ts pool.json swap --args 1,2 --selector 0x12345678
```

## Supported types

`uintN`, `intN`, `address`, `bool`, `bytesN`, `bytes`, and `string`. Dynamic
`bytes` and `string` values get the usual head and tail offset layout.

## Known limits

Arrays and tuples are rejected with a message naming the offending type. Keccak
is not bundled, so a function outside the table needs `--selector`.

## Tests

```sh
node --experimental-strip-types --test tests/*.test.ts
```
