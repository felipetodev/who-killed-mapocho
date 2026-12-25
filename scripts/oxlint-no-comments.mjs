const DIRECTIVE = /^\s*(oxlint-|@ts-|\/\s*<reference\s)/;

export default {
  meta: { name: "repo" },
  rules: {
    "no-comments": {
      create: (context) => ({
        Program() {
          for (const comment of context.sourceCode.getAllComments()) {
            if (comment.type === "Shebang") continue;
            if (DIRECTIVE.test(comment.value)) continue;
            context.report({
              loc: comment.loc,
              message: "Comments are not allowed. Use clear names instead.",
            });
          }
        },
      }),
    },
  },
};
