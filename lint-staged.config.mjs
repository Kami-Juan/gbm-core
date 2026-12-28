/** @type {import('lint-staged').Configuration} */
export default {
  '*.{js,mjs,cjs,ts,tsx}': ['eslint --fix --no-warn-ignored', 'prettier --write --ignore-unknown'],
  '*': 'prettier --write --ignore-unknown'
}
