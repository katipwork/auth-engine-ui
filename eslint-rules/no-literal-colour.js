// A component takes every colour from a role of @katipwork/auth-engine-tokens. These rules
// refuse a colour written out, and the two ways around the roles.

const names = `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond
blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk
crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta
darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue
darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey
dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray
green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush
lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray
lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine
mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen
mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy
oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise
palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red
rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue
slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise
violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/);

const named = new RegExp(`(?<![\\w-])(${names.join('|')})(?![\\w-])`, 'i');
const functions = /(?<![\w-])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk)\(/i;
const hex = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i;
/** A property that an application sets has no default; a component reads the role. */
const setting = /var\(\s*--ae-(?!role-)/;
/** A property or an attribute whose value is a colour or holds one. */
const colourKey = /color|colour|^background|^border|^outline|shadow|^fill$|^stroke$|^accent/i;
/** A property whose value holds names, which may be the same words as colours. */
const namesOnly = /^(font|font-family|animation|animation-name|grid.*|container.*|content)$/i;

const messages = {
  literal: 'Write no colour here: take it from a role of @katipwork/auth-engine-tokens.',
  setting: 'A component reads --ae-role-*, which has the default. An application sets the rest.',
  base: 'A component uses roles only, not the base values.',
};

const css = {
  meta: { type: 'problem', messages, schema: [] },
  create(context) {
    return {
      // The whole value as written, so that fallbacks and custom properties are seen too.
      Declaration(node) {
        const value = context.sourceCode
          .getText(node.value)
          .replace(/(["'])(?:\\.|(?!\1).)*\1|url\([^)]*\)/g, '');

        const words = namesOnly.test(node.property) ? '' : value;
        if (hex.test(value) || functions.test(value) || named.test(words)) {
          context.report({ node, messageId: 'literal' });
        }
        if (setting.test(value)) context.report({ node, messageId: 'setting' });
      },
    };
  },
};

const script = {
  meta: { type: 'problem', messages, schema: [] },
  create(context) {
    const keyOf = (node) => {
      const { parent } = node;
      if (parent.type === 'JSXAttribute') return parent.name.name;
      if (parent.type === 'Property') return parent.key.name ?? parent.key.value;
      return undefined;
    };
    const check = (node, text) => {
      const key = keyOf(node);
      const isColour = typeof key === 'string' && colourKey.test(key);
      if (hex.test(text) && !(key === 'href' || key === 'id')) {
        context.report({ node, messageId: 'literal' });
      } else if (functions.test(text) || (isColour && named.test(text))) {
        context.report({ node, messageId: 'literal' });
      }
      if (setting.test(text)) context.report({ node, messageId: 'setting' });
    };
    const fromTokens = (node) => {
      if (node.source?.value !== '@katipwork/auth-engine-tokens') return;
      for (const specifier of node.specifiers) {
        const imported = specifier.imported ?? specifier.local;
        if (specifier.type === 'ImportNamespaceSpecifier' || imported.name === 'base') {
          context.report({ node: specifier, messageId: 'base' });
        }
      }
    };

    return {
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value);
      },
      TemplateElement(node) {
        check(node.parent, node.value.raw);
      },
      ImportDeclaration: fromTokens,
      ExportNamedDeclaration: fromTokens,
    };
  },
};

export default { rules: { 'css-no-literal-colour': css, 'no-literal-colour': script } };
