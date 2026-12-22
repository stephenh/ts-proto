# Testing generated code

Always test generated TypeScript in `integration/<case>/`. Never build a one-off generator harness in `tests/`
or in the test itself. Do not construct descriptors, call `generateFile`, or transpile and evaluate code to test
generated behavior.

1. Reuse a fixture with the right generator options. If none fits, create a directory with a minimal `.proto`.
   Add `parameters.txt` only when the fixture needs non-default options.
2. Run `yarn proto2ts <case>` to regenerate the fixture. Include the generated `.ts` files in the change.
3. Import the generated module directly in a sibling `*-test.ts` and run `yarn test integration/<case>`.

Keep unit tests for generator internals in `tests/`.
