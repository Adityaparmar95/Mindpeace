import { Children, isValidElement, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

function plainText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  if (isValidElement(node)) return plainText(node.props.children);
  return '';
}

function CopyableCodeBlock({ children }) {
  const [copied, setCopied] = useState(false);
  const child = Children.toArray(children).find(isValidElement);
  const className = child?.props?.className || '';
  const language = className.match(/language-([\w+#.-]+)/)?.[1] || 'code';
  const source = plainText(child?.props?.children ?? children).replace(/\n$/, '');

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="terminal-code markdown-code-block">
      <div className="terminal-code-label">
        <span>{language}</span>
        <button type="button" className="copy-code-button" onClick={copyCode} aria-label="Copy code">
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

export default function MarkdownRenderer({ content = '' }) {
  return (
    <div className="reze-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre: ({ children }) => <CopyableCodeBlock>{children}</CopyableCodeBlock>,
          code: ({ className, children, ...props }) => (
            className
              ? <code className={className} {...props}>{children}</code>
              : <code className="inline-code" {...props}>{children}</code>
          ),
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>
          ),
        }}
      >
        {String(content || '')}
      </ReactMarkdown>
    </div>
  );
}
