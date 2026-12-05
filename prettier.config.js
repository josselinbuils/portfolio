/** @type {import('prettier').Config} */
export default {
  overrides: [
    {
      files: ['*.frag'],
      options: { parser: 'glsl-parser' },
    },
  ],
  plugins: ['prettier-plugin-glsl'],
  singleQuote: true,
};
