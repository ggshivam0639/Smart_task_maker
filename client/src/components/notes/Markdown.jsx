import ReactMarkdown from 'react-markdown';

// Raw HTML is never rendered: react-markdown escapes it by default, which keeps
// pasted notes from injecting markup.
const components = {
  h1: ({ node, ...props }) => <h1 className="mb-2 mt-5 text-lg font-semibold" {...props} />,
  h2: ({ node, ...props }) => <h2 className="mb-1.5 mt-4 text-base font-semibold" {...props} />,
  h3: ({ node, ...props }) => <h3 className="mb-1 mt-3 text-sm font-semibold" {...props} />,
  p: ({ node, ...props }) => <p className="my-2 leading-relaxed" {...props} />,
  ul: ({ node, ...props }) => <ul className="my-2 list-disc pl-5" {...props} />,
  ol: ({ node, ...props }) => <ol className="my-2 list-decimal pl-5" {...props} />,
  li: ({ node, ...props }) => <li className="my-0.5" {...props} />,
  a: ({ node, ...props }) => (
    <a className="text-primary underline" target="_blank" rel="noreferrer" {...props} />
  ),
  code: ({ node, ...props }) => (
    <code className="rounded bg-muted px-1 py-0.5 text-[0.85em]" {...props} />
  ),
  pre: ({ node, ...props }) => (
    <pre className="my-2 overflow-x-auto rounded-md bg-muted p-3 text-xs" {...props} />
  ),
  blockquote: ({ node, ...props }) => (
    <blockquote className="my-2 border-l-2 pl-3 text-muted-foreground" {...props} />
  ),
  hr: () => <hr className="my-4" />,
};

export default function Markdown({ content }) {
  if (!content.trim()) {
    return <p className="text-sm text-muted-foreground">Nothing written yet.</p>;
  }

  return (
    <div className="text-sm">
      <ReactMarkdown components={components}>{content}</ReactMarkdown>
    </div>
  );
}
