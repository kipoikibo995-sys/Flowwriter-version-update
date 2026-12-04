// DOCX export, loaded on demand so the docx library stays out of the initial bundle.
import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, SectionType,
  TableOfContents, UnderlineType, Header, Footer, PageNumber, LevelFormat,
} from "docx";
import { Chapter, FrontMatterItem, BackMatterItem, Metadata } from "../types";

import { PAPER_SIZES, PaperSizeKey, inch } from './exportDocx.sizes';

const NUMBERED = "wf-numbered";
type RunStyles = { bold?: boolean; italics?: boolean; underline?: boolean };

const getRuns = (node: Node, styles: RunStyles = {}): TextRun[] => {
  const runs: TextRun[] = [];
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      if (child.textContent) {
        runs.push(new TextRun({
          text: child.textContent,
          bold: styles.bold,
          italics: styles.italics,
          underline: styles.underline ? { type: UnderlineType.SINGLE } : undefined,
        }));
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === 'br') { runs.push(new TextRun({ break: 1 })); return; }
      const next = { ...styles };
      if (tag === 'b' || tag === 'strong') next.bold = true;
      if (tag === 'i' || tag === 'em') next.italics = true;
      if (tag === 'u') next.underline = true;
      runs.push(...getRuns(el, next));
    }
  });
  return runs;
};

const alignmentOf = (el: HTMLElement) => {
  const a = el.style?.textAlign;
  if (a === 'center') return AlignmentType.CENTER;
  if (a === 'right') return AlignmentType.RIGHT;
  if (a === 'justify') return AlignmentType.JUSTIFIED;
  return undefined;
};

const HEADINGS: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
  h1: HeadingLevel.HEADING_1, h2: HeadingLevel.HEADING_2, h3: HeadingLevel.HEADING_3,
  h4: HeadingLevel.HEADING_4, h5: HeadingLevel.HEADING_4, h6: HeadingLevel.HEADING_4,
};

// Each <ol> gets its own numbering instance so lists restart at 1.
let listInstance = 0;

const blockToParagraphs = (el: HTMLElement, opts: { headingsInToc: boolean; listLevel?: number; quote?: boolean }): Paragraph[] => {
  const tag = el.tagName.toLowerCase();
  const out: Paragraph[] = [];

  if (HEADINGS[tag]) {
    const text = el.textContent?.trim() || "";
    if (!text) return out;
    if (opts.headingsInToc) {
      out.push(new Paragraph({ text, heading: HEADINGS[tag], alignment: alignmentOf(el), spacing: { before: 240, after: 120 } }));
    } else {
      // Front matter headings (title page etc.) must not show up in the table of contents.
      out.push(new Paragraph({
        children: [new TextRun({ text, bold: true, size: tag === 'h1' ? 48 : 32 })],
        alignment: alignmentOf(el) ?? AlignmentType.CENTER,
        spacing: { before: 240, after: 240 },
      }));
    }
  } else if (tag === 'ul' || tag === 'ol') {
    const level = opts.listLevel ?? 0;
    const instance = tag === 'ol' ? ++listInstance : 0;
    Array.from(el.children).forEach((li) => {
      // Text of the item itself, without nested lists.
      const clone = li.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('ul, ol').forEach(n => n.remove());
      if (clone.textContent?.trim()) {
        out.push(new Paragraph({
          children: getRuns(clone),
          ...(tag === 'ol'
            ? { numbering: { reference: NUMBERED, level: Math.min(level, 2), instance } }
            : { bullet: { level: Math.min(level, 2) } }),
        }));
      }
      Array.from(li.children).forEach((nested) => {
        const t = nested.tagName.toLowerCase();
        if (t === 'ul' || t === 'ol') out.push(...blockToParagraphs(nested as HTMLElement, { ...opts, listLevel: level + 1 }));
      });
    });
  } else if (tag === 'blockquote') {
    Array.from(el.children).forEach((c) => out.push(...blockToParagraphs(c as HTMLElement, { ...opts, quote: true })));
    if (el.children.length === 0 && el.textContent?.trim()) {
      out.push(new Paragraph({ children: getRuns(el, { italics: true }), indent: { left: 720, right: 720 }, spacing: { line: 360, after: 200 } }));
    }
  } else if (tag === 'hr') {
    out.push(new Paragraph({ children: [new TextRun("* * *")], alignment: AlignmentType.CENTER, spacing: { before: 240, after: 240 } }));
  } else {
    // p, div and anything else that carries text
    if (!el.textContent?.trim()) return out;
    out.push(new Paragraph({
      children: getRuns(el, opts.quote ? { italics: true } : {}),
      alignment: alignmentOf(el),
      indent: opts.quote ? { left: 720, right: 720 } : undefined,
      spacing: { line: 360, after: 200 },
    }));
  }
  return out;
};

export const parseHtmlToDocx = (html: string, headingsInToc = true): Paragraph[] => {
  if (!html) return [];
  const root = document.createElement('div');
  root.innerHTML = html;

  if (root.children.length === 0) {
    return root.textContent?.trim() ? [new Paragraph({ children: getRuns(root), spacing: { line: 360, after: 200 } })] : [];
  }
  const pars: Paragraph[] = [];
  Array.from(root.children).forEach((child) => pars.push(...blockToParagraphs(child as HTMLElement, { headingsInToc })));
  return pars;
};

interface ExportInput {
  metadata: Metadata;
  frontMatter: FrontMatterItem[];
  chapters: Chapter[];
  backMatter: BackMatterItem[];
  paperSize: PaperSizeKey;
}

export const buildBookDocx = async ({ metadata, frontMatter, chapters, backMatter, paperSize }: ExportInput): Promise<Blob> => {
  listInstance = 0;
  const size = PAPER_SIZES[paperSize];
  // Equal side margins: wide enough for KDP's inside (gutter) minimum on every page,
  // without relying on mirrored margins, which this docx library cannot switch on.
  const page = {
    size: { width: size.width, height: size.height },
    margin: { top: inch(0.75), bottom: inch(0.75), left: inch(0.75), right: inch(0.75) },
  };
  const sections: any[] = [];

  frontMatter.filter(x => x.enabled).forEach(x => {
    if (x.id === 'toc') {
      sections.push({
        properties: { type: SectionType.NEXT_PAGE, page },
        children: [
          new Paragraph({ children: [new TextRun({ text: "Table of Contents", bold: true, size: 36 })], alignment: AlignmentType.CENTER, spacing: { after: 400 } }),
          new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-1" }),
        ],
      });
    } else {
      const children = parseHtmlToDocx(x.content, false);
      if (children.length) sections.push({ properties: { type: SectionType.NEXT_PAGE, page }, children });
    }
  });

  const bodyChildren: Paragraph[] = [];
  chapters.forEach((c, i) => {
    bodyChildren.push(new Paragraph({
      text: c.title || `Chapter ${i + 1}`,
      heading: HeadingLevel.HEADING_1,
      pageBreakBefore: i > 0,
      alignment: AlignmentType.CENTER,
      spacing: { before: 800, after: 400 },
    }));
    bodyChildren.push(...parseHtmlToDocx(c.content));
  });
  backMatter.filter(x => x.enabled).forEach(x => {
    const children = parseHtmlToDocx(x.content);
    if (!children.length) return;
    // Start every back matter section on a new page and make sure it has a TOC heading.
    bodyChildren.push(new Paragraph({ children: [], pageBreakBefore: true }));
    bodyChildren.push(...children);
  });
  if (bodyChildren.length === 0) bodyChildren.push(new Paragraph({ children: [] }));

  const headerPar = (text: string, o: { italics?: boolean; bold?: boolean }) =>
    new Header({ children: [new Paragraph({ children: [new TextRun({ text, ...o })], alignment: AlignmentType.CENTER })] });
  const pageNumberFooter = () =>
    new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] });

  sections.push({
    properties: { type: SectionType.NEXT_PAGE, page: { ...page, pageNumbers: { start: 1 } } },
    headers: {
      default: headerPar(metadata.title || "", { italics: true }),
      even: headerPar(metadata.author || metadata.title || "", { bold: true }),
    },
    footers: { default: pageNumberFooter(), even: pageNumberFooter() },
    children: bodyChildren,
  });

  const doc = new Document({
    creator: metadata.author || "Flowwriter",
    title: metadata.title,
    description: "Generated by Flowwriter",
    evenAndOddHeaderAndFooters: true,
    features: { updateFields: true }, // lets Word fill in the table of contents on open
    numbering: {
      config: [{
        reference: NUMBERED,
        levels: [0, 1, 2].map(level => ({
          level,
          format: level === 0 ? LevelFormat.DECIMAL : level === 1 ? LevelFormat.LOWER_LETTER : LevelFormat.LOWER_ROMAN,
          text: `%${level + 1}.`,
          alignment: AlignmentType.START,
          style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
        })),
      }],
    },
    styles: { paragraphStyles: [{ id: "Normal", name: "Normal", run: { font: "Georgia", size: 24 }, paragraph: { spacing: { line: 360 } } }] },
    sections,
  });

  return Packer.toBlob(doc);
};
