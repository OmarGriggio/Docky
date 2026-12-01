import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { PdfColor, PdfDocumentOptions, PdfTable, PdfTextOptions } from "./pdf-writer.types";
import { PdfFontFamily, readFontFiles } from "./pdf-fonts";
import { TextRun, TextStyle, layoutRichLines, paragraphsOf } from "../templates/rich-text";
import { tint } from "../templates/accent-color";

interface FontPair {
    regular: PDFFont;
    bold: PDFFont;
}

const DEFAULT_OPTIONS: Required<PdfDocumentOptions> = {
    margin: 50,
    pageSize: [595.28, 841.89], // A4
    font: "HELVETICA",
};

const LINE_SPACING = 16;
// Room left between a wrapped table cell and the next column.
const TABLE_CELL_GAP = 8;
// Between a table's column titles and the rule under them.
const TABLE_HEADER_RULE_GAP = 6;

const BLACK: PdfColor = { r: 0, g: 0, b: 0 };

// How much of its color a text's [f1]...[f5] band keeps (accent-color.ts's tint).
const TEXT_BAND_TINT = 0.3;

/** Converts a length in millimeters to PDF points, for templates laid out against a physical spec (e.g. Swiss QR-bill). */
export const mm = (value: number) => value * (72 / 25.4);

export class PdfWriter {

    private page: PDFPage;
    private cursorY: number;

    // Every page ever created, in order - drawPageNumbers() below needs the
    // full set (not just the current one) once everything else is drawn, to
    // know each page's own position and the final total. excludedPages
    // holds pages left out of that numbering entirely (the Swiss QR-bill's
    // own page, which has no room for extra printed content) - identity-
    // based (a PDFPage is a real object, one instance per page), not by
    // index, since a page can be excluded from the flowing side of the API
    // without this writer otherwise tracking "which index is that".
    private allPages: PDFPage[];
    private excludedPages = new Set<PDFPage>();

    // Drawn on every new page as it's created - a page break in the middle
    // of flowing text included - see setPageDecorator().
    private pageDecorator: (() => void) | null = null;

    // How low flowing text may go before a page break - the margin by
    // default, higher when the bottom margin holds a footer (setBottomLimit).
    private bottomLimit: number;

    // The fonts text is drawn in: the document's own (options.font), or
    // Helvetica while useStandardFont() is on - the Swiss QR-bill's payment
    // part must be printed in Helvetica/Arial/Frutiger/Liberation Sans.
    private fonts: FontPair;

    // The text color when a call names none: the template's (setTextColor),
    // black on the QR-bill's page (useStandardFont).
    private documentTextColor: PdfColor = BLACK;
    private textColor: PdfColor = BLACK;

    private constructor(
        private readonly doc: PDFDocument,
        private readonly documentFonts: FontPair,
        private readonly standardFonts: FontPair,
        private readonly options: Required<PdfDocumentOptions>,
    ) {
        this.fonts = documentFonts;
        this.page = doc.addPage(options.pageSize);
        this.cursorY = this.page.getHeight() - options.margin;
        this.allPages = [this.page];
        this.bottomLimit = options.margin;
    }

    /** Keeps flowing text at least this high above the page's bottom edge - e.g. clear of a footer drawn in the bottom margin. */
    setBottomLimit(y: number) {
        this.bottomLimit = y;
    }

    static async create(options: PdfDocumentOptions = {}): Promise<PdfWriter> {
        const resolved = { ...DEFAULT_OPTIONS, ...options };
        const doc = await PDFDocument.create();
        const standardFonts = {
            regular: await doc.embedFont(StandardFonts.Helvetica),
            bold: await doc.embedFont(StandardFonts.HelveticaBold),
        };
        const documentFonts = await PdfWriter.embedFamily(doc, resolved.font) ?? standardFonts;

        return new PdfWriter(doc, documentFonts, standardFonts, resolved);
    }

    private static async embedFamily(doc: PDFDocument, family: PdfFontFamily): Promise<FontPair | null> {
        if (family === "HELVETICA") {
            return null;
        }
        doc.registerFontkit(fontkit);
        const files = await readFontFiles(family);
        return {
            regular: await doc.embedFont(files.regular, { subset: true }),
            bold: await doc.embedFont(files.bold, { subset: true }),
        };
    }

    /** Draws in Helvetica and black from now on, whatever the document's font and text color - the Swiss QR-bill's page. */
    useStandardFont() {
        this.fonts = this.standardFonts;
        this.textColor = BLACK;
    }

    /** Back to the document's own font and text color. */
    useDocumentFont() {
        this.fonts = this.documentFonts;
        this.textColor = this.documentTextColor;
    }

    /** What text is printed in unless told otherwise - its template's text color (black by default). */
    setTextColor(color: PdfColor | null) {
        this.documentTextColor = color ?? BLACK;
        this.textColor = this.documentTextColor;
    }

    title(text: string) {
        this.text(text, { size: 18, bold: true });
        this.cursorY -= 6;
    }

    text(text: string, options: PdfTextOptions = {}) {
        const size = options.size ?? 11;
        const indent = options.indent ?? 0;
        const marginBottom = options.marginBottom ?? 0;
        const marginTop = options.marginTop ?? 0;
        const font = options.bold ? this.fonts.bold : this.fonts.regular;
        const color = options.color ?? this.textColor;
        const maxWidth = this.page.getWidth() - this.options.margin * 2 - indent;

        this.cursorY -= marginTop;
        
        for (const paragraph of text.replace(/\t/g, " ").replace(/\r\n?/g, "\n").split("\n")) {
            for (const line of this.wrapText(this.printable(paragraph, font), font, size, maxWidth)) {
                this.ensureSpace();

                this.page.drawText(line, {
                    x: this.options.margin + indent,
                    y: this.cursorY,
                    size,
                    font,
                    color: rgb(color.r, color.g, color.b),
                });

                this.cursorY -= size + 4;
            }
        }

        this.cursorY -= marginBottom;
    }

    /**
     * Flowing text with styled passages (rich-text.ts: bold, the palette's
     * colors on the characters or as a band behind them) - like text(),
     * line by line. `palette`: the template's colors, [c1] being the first;
     * one it doesn't have leaves its passages in the text color, without a band.
     */
    richText(runs: TextRun[], palette: readonly (PdfColor | null)[], options: PdfTextOptions = {}) {
        const size = options.size ?? 11;
        const indent = options.indent ?? 0;
        const black = options.color ?? this.textColor;
        const colorAt = (position: number | null) => position ? palette[position - 1] ?? null : null;
        const maxWidth = this.page.getWidth() - this.options.margin * 2 - indent;
        const fontOf = (style: TextStyle) => style.bold || options.bold ? this.fonts.bold : this.fonts.regular;
        const measure = (text: string, style: TextStyle) => fontOf(style).widthOfTextAtSize(this.printable(text, fontOf(style)), size);

        this.cursorY -= options.marginTop ?? 0;
        for (const paragraph of paragraphsOf(runs)) {
            for (const line of layoutRichLines(paragraph, measure, maxWidth)) {
                this.ensureSpace();
                let x = this.options.margin + indent;
                for (const run of line) {
                    const font = fontOf(run.style);
                    const text = this.printable(run.text, font);
                    const width = font.widthOfTextAtSize(text, size);
                    const bandColor = colorAt(run.style.background);
                    // Lightened, like the total's band - the text on it stays readable.
                    const band = bandColor ? tint(bandColor, TEXT_BAND_TINT) : null;
                    if (band) {
                        // From below the descenders to above the capitals -
                        // the bands of two lines in a row just touch.
                        this.drawRect(x, this.cursorY - size * 0.28, width, size * 1.25, band);
                    }
                    const color = colorAt(run.style.color) ?? black;
                    this.page.drawText(text, { x, y: this.cursorY, size, font, color: rgb(color.r, color.g, color.b) });
                    x += width;
                }
                this.cursorY -= size + 4;
            }
        }
        this.cursorY -= options.marginBottom ?? 0;
    }

    // The standard Helvetica fonts only cover WinAnsi (Latin-1 plus a few
    // signs) - drawing or measuring anything else (an emoji, an arrow typed
    // into a client's name) throws and the whole PDF fails. Every string
    // drawn or measured goes through here first: what the font can't print
    // becomes "?", the rest is left exactly as typed.
    private readonly characterSets = new Map<PDFFont, Set<number>>();

    private printable(text: string, font: PDFFont): string {
        let characters = this.characterSets.get(font);
        if (!characters) {
            characters = new Set(font.getCharacterSet());
            this.characterSets.set(font, characters);
        }
        let result = "";
        for (const character of text) {
            result += characters.has(character.codePointAt(0)!) ? character : "?";
        }
        return result;
    }

    /** `text` split into the lines text() would draw it on within `maxWidth` - for a block laid out by hand (drawTextAt), e.g. an address in a fixed column. */
    wrapLines(text: string, maxWidth: number, options: PdfTextOptions = {}): string[] {
        const font = options.bold ? this.fonts.bold : this.fonts.regular;
        return text.replace(/\t/g, " ").replace(/\r\n?/g, "\n").split("\n")
            .flatMap(paragraph => this.wrapText(this.printable(paragraph, font), font, options.size ?? 11, maxWidth));
    }

    private wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
        // Leading spaces are an indent the author typed on purpose (e.g. to
        // push a signature to the right) - split(" ") alone would drop them:
        // each empty "word" before the first real one lands on a still-empty
        // line and just replaces it with another empty string. Kept on the
        // first line only; a wrapped continuation line starts flush left.
        const leading = /^ */.exec(text)![0];
        const words = text.slice(leading.length).split(" ");
        const lines: string[] = [];
        let currentLine = "";

        for (const word of words) {
            const candidate = currentLine ? `${currentLine} ${word}` : (lines.length === 0 ? leading : "") + word;

            if (!currentLine || font.widthOfTextAtSize(candidate, size) <= maxWidth) {
                currentLine = candidate;
            } else {
                lines.push(currentLine);
                currentLine = word;
            }
        }
        lines.push(currentLine);

        return lines;
    }

    line() {
        this.ensureSpace();

        this.page.drawLine({
            start: { x: this.options.margin, y: this.cursorY },
            end: { x: this.page.getWidth() - this.options.margin, y: this.cursorY },
            thickness: 0.5,
            color: rgb(0.7, 0.7, 0.7),
        });

        this.cursorY -= LINE_SPACING;
    }

    table(table: PdfTable) {
        this.ensureSpace();

        let x = this.options.margin;
        for (const column of table.columns) {
            this.page.drawText(this.printable(column.title, this.fonts.bold), {
                x: column.align === "right" ? x + column.width - this.textWidth(column.title, { bold: true }) : x,
                y: this.cursorY,
                size: 11,
                font: this.fonts.bold,
                color: rgb(this.textColor.r, this.textColor.g, this.textColor.b),
            });
            x += column.width;
        }
        // The rule just under the titles, a line's room before the first row.
        this.cursorY -= TABLE_HEADER_RULE_GAP;

        this.line();

        for (const row of table.rows) {
            // A left-aligned cell wraps within its column (a little gap kept
            // before the next one); an amount stays on one line. The row
            // takes its tallest cell's height, kept on one page.
            const cells = table.columns.map(column => {
                const value = row[column.key];
                const text = this.printable(value == null ? "" : String(value), this.fonts.regular);
                return column.align === "right" ? [text] : this.wrapText(text, this.fonts.regular, 11, column.width - TABLE_CELL_GAP);
            });
            const lineCount = Math.max(1, ...cells.map(lines => lines.length));
            this.ensureSpace();
            this.reserve((lineCount - 1) * LINE_SPACING);

            x = this.options.margin;
            table.columns.forEach((column, index) => {
                cells[index].forEach((text, line) => {
                    this.page.drawText(text, {
                        x: column.align === "right" ? x + column.width - this.textWidth(text) : x,
                        y: this.cursorY - line * LINE_SPACING,
                        size: 11,
                        font: this.fonts.regular,
                        color: rgb(this.textColor.r, this.textColor.g, this.textColor.b),
                    });
                });
                x += column.width;
            });
            this.cursorY -= lineCount * LINE_SPACING;
        }
    }

    private ensureSpace() {
        if (this.cursorY < this.bottomLimit) {
            this.newPage();
        }
    }

    /** Starts a fresh page, independent of the text cursor, and returns to work on it - decorated first, if a decorator is set (see setPageDecorator). */
    newPage(size: [number, number] = this.options.pageSize) {
        this.page = this.doc.addPage(size);
        this.cursorY = this.page.getHeight() - this.options.margin;
        this.allPages.push(this.page);
        this.pageDecorator?.();
    }

    /** Draws `decorate` (e.g. a header image, then lowers the cursor below it) on the current page right away, and on every page created afterwards. */
    setPageDecorator(decorate: () => void) {
        this.pageDecorator = decorate;
        decorate();
    }

    /** Runs `draw` on every page left in the numbering (see excludeCurrentPageFromNumbering - the QR-bill's) - each in turn becomes the current page for drawAt-style calls. For something drawn once all the content is known, e.g. a footer. */
    forEachNumberedPage(draw: () => void) {
        const current = this.page;
        for (const page of this.allPages.filter(page => !this.excludedPages.has(page))) {
            this.page = page;
            draw();
        }
        this.page = current;
    }

    /** How many pages there are so far - a template compares it before and after reserve() to know a page break happened (a table repeating its header). */
    pageCount(): number {
        return this.allPages.length;
    }

    pageWidth(): number {
        return this.page.getWidth();
    }

    /** How far above the very bottom of the current page the flowing text cursor still is - lets a caller decide whether a fixed-height block (e.g. the Swiss QR-bill's own 105mm) still fits below it without a new page. */
    remainingHeight(): number {
        return this.cursorY;
    }

    /** Moves the flowing cursor down to at least this Y, never back up - for after drawing something via an absolute-position primitive (e.g. a logo placed by hand), so text resumes safely below it instead of overlapping. */
    lowerCursorTo(y: number) {
        this.cursorY = Math.min(this.cursorY, y);
    }

    marginValue(): number {
        return this.options.margin;
    }

    pageHeight(): number {
        return this.page.getHeight();
    }

    /** Draws text at an explicit position, bypassing the flowing text cursor. */
    drawTextAt(text: string, x: number, y: number, options: PdfTextOptions = {}) {
        const color = options.color ?? this.textColor;
        const font = options.bold ? this.fonts.bold : this.fonts.regular;
        this.page.drawText(this.printable(text, font), {
            x,
            y,
            size: options.size ?? 11,
            font,
            color: rgb(color.r, color.g, color.b),
        });
    }

    /** Same as drawTextAt, but `rightX` is where the text ends - for a column of amounts aligned on their last digit. */
    drawTextRightAt(text: string, rightX: number, y: number, options: PdfTextOptions = {}) {
        this.drawTextAt(text, rightX - this.textWidth(text, options), y, options);
    }

    textWidth(text: string, options: PdfTextOptions = {}): number {
        const font = options.bold ? this.fonts.bold : this.fonts.regular;
        return font.widthOfTextAtSize(this.printable(text, font), options.size ?? 11);
    }

    /** Starts a new page first if fewer than `height` points are left above the bottom margin - for a block drawn by hand (absolute positions) that mustn't be split across pages. */
    reserve(height: number) {
        if (this.cursorY - height < this.bottomLimit) {
            this.newPage();
        }
    }

    /** Moves the flowing cursor down by `distance` points. */
    moveDown(distance: number) {
        this.cursorY -= distance;
    }

    /** The height text() would take to write `text` with these options, its line wrapping and margins included. */
    textHeight(text: string, options: PdfTextOptions = {}): number {
        const size = options.size ?? 11;
        const font = options.bold ? this.fonts.bold : this.fonts.regular;
        const maxWidth = this.page.getWidth() - this.options.margin * 2 - (options.indent ?? 0);
        const lines = text.replace(/\t/g, " ").replace(/\r\n?/g, "\n").split("\n")
            .reduce((count, paragraph) => count + this.wrapText(this.printable(paragraph, font), font, size, maxWidth).length, 0);
        return (options.marginTop ?? 0) + lines * (size + 4) + (options.marginBottom ?? 0);
    }

    /** Draws a line between two explicit points, bypassing the flowing text cursor. */
    drawLineAt(from: { x: number; y: number }, to: { x: number; y: number }, thickness = 1, color: PdfColor = { r: 0, g: 0, b: 0 }) {
        this.page.drawLine({ start: from, end: to, thickness, color: rgb(color.r, color.g, color.b) });
    }

    drawRect(x: number, y: number, width: number, height: number, color: PdfColor) {
        this.page.drawRectangle({ x, y, width, height, color: rgb(color.r, color.g, color.b) });
    }

    /** Draws an "L" tick at each corner of a rectangle, marking an empty field to fill in by hand. */
    drawCornerMarks(x1: number, y1: number, x2: number, y2: number, markLength = 8.5) {
        const corners = [
            { x: x1, y: y1, dx: 1, dy: 1 },
            { x: x2, y: y1, dx: -1, dy: 1 },
            { x: x1, y: y2, dx: 1, dy: -1 },
            { x: x2, y: y2, dx: -1, dy: -1 },
        ];

        for (const corner of corners) {
            this.drawLineAt({ x: corner.x, y: corner.y }, { x: corner.x + corner.dx * markLength, y: corner.y });
            this.drawLineAt({ x: corner.x, y: corner.y }, { x: corner.x, y: corner.y + corner.dy * markLength });
        }
    }

    async embedPng(imageBytes: Uint8Array): Promise<PDFImage> {
        return this.doc.embedPng(imageBytes);
    }

    async embedJpg(imageBytes: Uint8Array): Promise<PDFImage> {
        return this.doc.embedJpg(imageBytes);
    }

    /** opacity defaults to fully opaque (1) - pdf-lib's own drawImage option, passed straight through. */
    drawImage(image: PDFImage, x: number, y: number, width: number, height: number, opacity = 1) {
        this.page.drawImage(image, { x, y, width, height, opacity });
    }

    /** Draws an image centered horizontally on the page, advancing the flowing text cursor below it. */
    drawImageCentered(image: PDFImage, width: number, height: number, marginBottom = 0) {
        this.ensureSpace();

        const x = (this.page.getWidth() - width) / 2;
        this.cursorY -= height;
        this.page.drawImage(image, { x, y: this.cursorY, width, height });
        this.cursorY -= marginBottom;
    }

    /** Leaves the *current* page out of drawPageNumbers() below - e.g. right after drawing the Swiss QR-bill, whose own official layout has no room for extra printed content. */
    excludeCurrentPageFromNumbering() {
        this.excludedPages.add(this.page);
    }

    /** Draws "Page X/Y" centered in the bottom margin of every page not excluded via excludeCurrentPageFromNumbering() - X/Y only count those pages, so an excluded page (the QR-bill's own) doesn't shift or inflate the numbering of the rest. Call once, after all content is drawn: the total isn't known until then. */
    drawPageNumbers(labelOf: (n: number, total: number) => string = (n, total) => `Page ${n}/${total}`) {
        const numberedPages = this.allPages.filter(page => !this.excludedPages.has(page));
        const total = numberedPages.length;
        const size = 9;

        numberedPages.forEach((page, index) => {
            const label = labelOf(index + 1, total);
            const width = this.fonts.regular.widthOfTextAtSize(label, size);

            page.drawText(label, {
                x: (page.getWidth() - width) / 2,
                y: this.options.margin / 2 - size / 2,
                size,
                font: this.fonts.regular,
                color: rgb(0.5, 0.5, 0.5),
            });
        });
    }

    async save(): Promise<Uint8Array> {
        return this.doc.save();
    }
}
