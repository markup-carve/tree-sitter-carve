type BaseNode = {
  type: string;
  named: boolean;
};

type ChildNode = {
  multiple: boolean;
  required: boolean;
  types: BaseNode[];
};

type NodeInfo =
  | (BaseNode & {
      subtypes: BaseNode[];
    })
  | (BaseNode & {
      fields: { [name: string]: ChildNode };
      children: ChildNode[];
    });

type QueryName =
  | "context"
  | "folds"
  | "highlights"
  | "indents"
  | "injections"
  | "locals"
  | "tags"
  | "textobjects";

type Language = {
  name: string;
  // `any`, because the optional `tree-sitter` peer types this handle itself.
  language: any;
  nodeTypeInfo: NodeInfo[];
  /**
   * The source of a shipped query, in a form `new Parser.Query()` accepts.
   * An `#offset!` directive becomes the property `offset.<capture>`, whose
   * value holds its four numbers: `"0 1 0 -1"`.
   */
  querySource(name: QueryName): string;
};

declare const language: Language;
export = language;
