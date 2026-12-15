'use client';

import { Copy, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { copyText } from '@/lib/clipboard';
import { downloadBlob, downloadText } from '@/lib/download';
import { Button, IconButton, type ButtonSize, type ButtonVariant } from './Button';
import { DrawnCheck } from './marks';
import { toast } from './toast';
import { s } from '@/strings/ui/actions';
import { isFunction, isString } from '@/lib/guards';

/** The fuller name, if it holds the words on the button: what is seen must be in what is announced. */
function nameWith(label: string, what: string | undefined): string | undefined {
  return what && what.toLowerCase().includes(label.toLowerCase()) ? what : undefined;
}

export interface CopyButtonProps {
  /** The text to copy, or a function that produces it when clicked. */
  text: string | (() => string);
  /** Button text. Omit for an icon-only button. */
  label?: string;
  /**
   * What is copied, as the button's accessible name: "Copy SHA-256". Needed
   * when the button is icon-only, and wherever several copy buttons share a
   * page. With a `label`, it is used only if it contains the label.
   */
  what?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string;
}

export function CopyButton(props: CopyButtonProps) {
  const size = props.size ?? 'sm';
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  async function onClick() {
    const value = isFunction(props.text) ? props.text() : props.text;
    if (await copyText(value)) {
      setCopied(true);
      toast(s.copied, { tone: 'ok' });
    } else {
      toast(s.copyBlocked, { tone: 'danger' });
    }
  }

  const icon = copied ? <DrawnCheck /> : <Copy aria-hidden="true" />;
  if (!props.label) {
    return (
      <IconButton
        label={props.what ?? s.copy}
        icon={icon}
        variant={props.variant ?? 'ghost'}
        size={size === 'sm' ? 'sm' : 'md'}
        disabled={props.disabled}
        onClick={onClick}
        className={props.className}
      />
    );
  }
  return (
    <Button
      variant={props.variant ?? 'secondary'}
      size={size}
      icon={icon}
      aria-label={nameWith(props.label, props.what)}
      disabled={props.disabled}
      onClick={onClick}
      className={props.className}
    >
      {props.label}
    </Button>
  );
}

export interface DownloadButtonProps {
  /** Suggested file name, with extension. */
  filename: string;
  /** What to save: text, a Blob, or a function producing either when clicked. */
  content: string | Blob | (() => string | Blob | Promise<string | Blob>);
  /** MIME type for text content. */
  type?: string;
  label?: string;
  /** The button's accessible name when `label` alone does not say which file: "Save notes.txt". */
  what?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string;
}

export function DownloadButton(props: DownloadButtonProps) {
  const type = props.type ?? 'text/plain';
  const size = props.size ?? 'sm';
  async function onClick() {
    try {
      const value = isFunction(props.content) ? await props.content() : props.content;
      if (isString(value)) downloadText(value, props.filename, type);
      else downloadBlob(value, props.filename);
    } catch {
      toast(s.downloadFailed, { tone: 'danger' });
    }
  }

  const icon = <Download aria-hidden="true" />;
  if (!props.label) {
    return (
      <IconButton
        label={props.what ?? s.download(props.filename)}
        icon={icon}
        variant={props.variant ?? 'ghost'}
        size={size === 'sm' ? 'sm' : 'md'}
        disabled={props.disabled}
        onClick={onClick}
        className={props.className}
      />
    );
  }
  return (
    <Button
      variant={props.variant ?? 'secondary'}
      size={size}
      icon={icon}
      aria-label={nameWith(props.label, props.what)}
      disabled={props.disabled}
      onClick={onClick}
      className={props.className}
    >
      {props.label}
    </Button>
  );
}
