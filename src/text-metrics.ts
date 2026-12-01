// ============================================================================
// Text Metrics — per-character advance widths for SVG layout
// ============================================================================
//
// Layout runs without a DOM, so label widths come from advance-width tables
// measured in Chrome (canvas measureText, 1000px, kerning ignored) for the two
// font stacks the renderers emit in practice:
//
//   'Inter', system-ui, sans-serif             (the default `font` option)
//   'Noto Sans CJK JP', system-ui, sans-serif  (docsgen and CJK documents)
//
// Values are 1/1000 em. The table is chosen by the `font` render option (see
// `withFontMetrics`); any other family uses the per-character maximum of both
// tables so labels still fit. Kana, kanji and full-width forms are 1 em in
// both stacks; half-width forms are 1/2 em.
// `__tests__/text-metrics.test.ts` pins the estimator against Chrome-measured
// string widths (fixture data) so a table edit cannot drift silently.
// ============================================================================

type WeightKey = 400 | 500 | 600 | 700
type FontKey = 'inter' | 'noto'

const WEIGHT_KEYS: readonly WeightKey[] = [400, 500, 600, 700]

/** U+0020–U+007E followed by U+00A0–U+00FF, space-separated, per font and weight. */
const LATIN_ADVANCES: Readonly<Record<FontKey, Readonly<Record<WeightKey, string>>>> = {
  inter: {
    400:
      '281 288 466 633 642 982 644 300 365 365 501 662 288 460 288 360 631 407 610 618 646 ' +
      '593 620 566 619 620 288 302 662 662 662 511 966 690 654 730 722 601 590 746 743 269 ' +
      '571 672 565 903 753 765 639 765 644 642 646 744 690 985 682 679 629 365 360 365 471 ' +
      '456 323 562 612 571 612 583 370 613 591 242 242 549 242 876 591 600 612 612 376 528 ' +
      '327 591 562 818 546 562 552 426 332 426 662 281 288 571 611 725 550 270 568 591 914 ' +
      '454 582 662 0 666 478 456 662 442 446 323 586 602 288 268 304 482 582 802 847 882 ' +
      '511 690 690 690 690 690 690 994 730 601 601 601 601 269 269 269 269 735 753 765 765 ' +
      '765 765 765 662 765 744 744 744 744 679 636 616 562 562 562 562 562 562 918 571 583 ' +
      '583 583 583 242 242 242 242 582 591 600 600 600 600 600 662 600 591 591 591 591 562 ' +
      '612 562',
    500:
      '267 304 495 639 646 993 653 313 369 369 520 668 303 462 303 370 646 415 616 627 656 ' +
      '603 630 571 629 630 303 315 668 668 668 527 982 709 657 733 722 603 589 748 745 272 ' +
      '575 688 565 913 756 767 642 769 648 646 653 740 709 1003 701 696 641 369 370 369 477 ' +
      '463 337 568 618 577 618 587 379 620 602 252 252 559 252 888 602 604 618 618 387 539 ' +
      '340 602 575 829 557 575 559 440 346 440 668 267 304 577 620 737 557 293 568 602 914 ' +
      '457 608 668 0 665 465 457 668 448 455 337 600 601 303 300 314 485 608 817 858 894 ' +
      '527 709 709 709 709 709 709 1003 733 603 603 603 603 272 272 272 272 743 756 767 767 ' +
      '767 767 767 668 767 740 740 740 740 696 647 630 568 568 568 568 568 568 915 577 587 ' +
      '587 587 587 252 252 252 252 588 602 604 604 604 604 604 668 604 602 602 602 602 575 ' +
      '618 575',
    600:
      '252 321 523 644 650 1004 663 326 373 373 540 673 319 465 319 379 660 423 623 636 666 ' +
      '612 640 576 640 640 319 329 673 673 673 544 999 728 659 737 722 606 588 749 746 277 ' +
      '580 703 565 922 759 769 645 773 652 650 660 736 728 1020 720 713 652 373 379 373 481 ' +
      '469 351 574 624 582 624 591 389 626 612 262 262 569 262 900 612 609 624 624 397 549 ' +
      '353 612 587 839 569 588 566 455 359 455 673 252 321 582 629 749 564 316 568 612 914 ' +
      '460 634 673 0 664 452 458 673 454 463 351 614 600 319 332 324 487 634 831 870 907 ' +
      '544 728 728 728 728 728 728 1013 737 606 606 606 606 277 277 277 277 752 759 769 769 ' +
      '769 769 769 673 769 736 736 736 736 713 658 644 574 574 574 574 574 574 913 582 591 ' +
      '591 591 591 262 262 262 262 594 612 609 609 609 609 609 673 609 612 612 612 612 588 ' +
      '624 588',
    700:
      '237 338 552 649 655 1016 672 339 377 377 559 679 334 468 334 388 674 431 630 646 676 ' +
      '622 649 582 651 649 334 343 679 679 679 560 1016 747 662 740 722 607 587 750 747 281 ' +
      '584 719 565 932 762 770 648 777 657 655 668 732 747 1038 738 731 664 377 388 377 487 ' +
      '476 365 581 630 588 630 596 398 632 623 271 271 580 271 913 623 613 630 630 407 560 ' +
      '366 623 600 850 580 602 573 469 372 469 679 237 338 588 639 762 570 339 568 623 914 ' +
      '464 660 679 0 662 439 460 679 460 472 365 628 599 334 364 333 490 660 846 881 920 ' +
      '560 747 747 747 747 747 747 1022 740 607 607 607 607 281 281 281 281 760 762 770 770 ' +
      '770 770 770 679 770 732 732 732 732 731 669 657 581 581 581 581 581 581 910 588 596 ' +
      '596 596 596 271 271 271 271 599 623 613 613 613 613 613 679 613 623 623 623 623 602 ' +
      '630 602',
  },
  noto: {
    400:
      '224 323 474 555 555 921 680 278 338 338 467 555 278 347 278 392 555 555 555 555 555 ' +
      '555 555 555 555 555 278 278 555 555 555 474 946 608 657 638 688 589 552 689 728 293 ' +
      '535 646 543 812 723 742 633 742 635 596 599 721 575 878 573 531 603 338 392 338 555 ' +
      '559 606 563 618 510 620 554 325 564 607 275 275 552 284 926 610 606 620 620 388 468 ' +
      '377 607 521 802 498 521 475 338 270 338 555 224 323 555 555 555 555 270 1000 606 832 ' +
      '386 479 555 0 473 606 370 1000 411 411 606 628 1000 561 606 411 407 479 873 903 889 ' +
      '474 608 608 608 608 608 608 918 638 589 589 589 589 293 293 293 293 712 723 742 742 ' +
      '742 742 742 1000 742 721 721 721 721 531 652 643 563 563 563 563 563 563 877 510 554 ' +
      '554 554 554 275 275 275 275 608 610 606 606 606 606 606 1000 606 607 607 607 607 521 ' +
      '620 521',
    500:
      '224 323 474 555 555 921 680 278 338 338 467 555 278 347 278 392 555 555 555 555 555 ' +
      '555 555 555 555 555 278 278 555 555 555 474 946 608 657 638 688 589 552 689 728 293 ' +
      '535 646 543 812 723 742 633 742 635 596 599 721 575 878 573 531 603 338 392 338 555 ' +
      '559 606 563 618 510 620 554 325 564 607 275 275 552 284 926 610 606 620 620 388 468 ' +
      '377 607 521 802 498 521 475 338 270 338 555 224 323 555 555 555 555 270 1000 606 832 ' +
      '386 479 555 0 473 606 370 1000 411 411 606 628 1000 561 606 411 407 479 873 903 889 ' +
      '474 608 608 608 608 608 608 918 638 589 589 589 589 293 293 293 293 712 723 742 742 ' +
      '742 742 742 1000 742 721 721 721 721 531 652 643 563 563 563 563 563 563 877 510 554 ' +
      '554 554 554 275 275 275 275 608 610 606 606 606 606 606 1000 606 607 607 607 607 521 ' +
      '620 521',
    600:
      '227 370 574 590 590 963 740 325 378 378 507 590 325 370 325 387 590 590 590 590 590 ' +
      '590 590 590 590 590 325 325 590 590 590 514 1007 641 681 656 714 615 585 717 757 330 ' +
      '568 686 578 853 749 770 667 770 682 624 625 748 619 915 627 580 613 378 387 378 590 ' +
      '567 626 591 644 527 644 581 372 597 640 304 306 604 315 964 641 626 644 644 436 495 ' +
      '421 637 576 863 562 574 511 378 296 378 590 227 370 590 590 590 590 296 1000 626 849 ' +
      '403 529 590 0 513 626 404 1000 424 424 626 664 1000 592 626 424 420 529 909 948 921 ' +
      '514 641 641 641 641 641 641 951 656 615 615 615 615 330 330 330 330 742 749 770 770 ' +
      '770 770 770 1000 770 748 748 748 748 580 690 700 591 591 591 591 591 591 891 527 581 ' +
      '581 581 581 304 304 304 304 630 641 626 626 626 626 626 1000 626 637 637 637 637 574 ' +
      '644 574',
    700:
      '227 370 574 590 590 963 740 325 378 378 507 590 325 370 325 387 590 590 590 590 590 ' +
      '590 590 590 590 590 325 325 590 590 590 514 1007 641 681 656 714 615 585 717 757 330 ' +
      '568 686 578 853 749 770 667 770 682 624 625 748 619 915 627 580 613 378 387 378 590 ' +
      '567 626 591 644 527 644 581 372 597 640 304 306 604 315 964 641 626 644 644 436 495 ' +
      '421 637 576 863 562 574 511 378 296 378 590 227 370 590 590 590 590 296 1000 626 849 ' +
      '403 529 590 0 513 626 404 1000 424 424 626 664 1000 592 626 424 420 529 909 948 921 ' +
      '514 641 641 641 641 641 641 951 656 615 615 615 615 330 330 330 330 742 749 770 770 ' +
      '770 770 770 1000 770 748 748 748 748 580 690 700 591 591 591 591 591 591 891 527 581 ' +
      '581 581 581 304 304 304 304 630 641 626 626 626 626 626 1000 626 637 637 637 637 574 ' +
      '644 574',
  },
}

/** [code point, Inter 400/500/600/700, Noto Sans CJK JP 400/500/600/700] */
const SYMBOL_ADVANCES: ReadonlyArray<readonly number[]> = [
  [0x2013, 500, 500, 500, 500, 536, 536, 544, 544], // –
  [0x2014, 1000, 1000, 1000, 1000, 894, 894, 908, 908], // —
  [0x2018, 261, 277, 294, 310, 278, 278, 325, 325], // ‘
  [0x2019, 261, 277, 294, 310, 278, 278, 325, 325], // ’
  [0x201a, 241, 257, 272, 289, 278, 278, 325, 325], // ‚
  [0x201c, 440, 474, 507, 540, 474, 474, 574, 574], // “
  [0x201d, 440, 471, 502, 532, 474, 474, 574, 574], // ”
  [0x201e, 421, 451, 480, 510, 474, 474, 574, 574], // „
  [0x2022, 562, 533, 503, 474, 340, 340, 378, 378], // •
  [0x2026, 864, 910, 956, 1002, 1000, 1000, 1000, 1000], // …
  [0x2030, 1335, 1354, 1372, 1390, 1000, 1000, 1000, 1000], // ‰
  [0x2032, 223, 240, 257, 274, 278, 278, 325, 325], // ′
  [0x2033, 442, 478, 512, 547, 474, 474, 574, 574], // ″
  [0x2039, 384, 400, 416, 431, 302, 302, 324, 324], // ‹
  [0x203a, 384, 400, 416, 431, 302, 302, 324, 324], // ›
  [0x20ac, 666, 672, 679, 685, 555, 555, 590, 590], // €
  [0x2122, 611, 621, 630, 640, 711, 711, 760, 760], // ™
  [0x2190, 954, 954, 954, 954, 1000, 1000, 1000, 1000], // ←
  [0x2191, 834, 858, 881, 905, 1000, 1000, 1000, 1000], // ↑
  [0x2192, 954, 954, 954, 954, 1000, 1000, 1000, 1000], // →
  [0x2193, 834, 858, 881, 905, 1000, 1000, 1000, 1000], // ↓
  [0x2194, 1341, 1341, 1341, 1341, 1000, 1000, 1000, 1000], // ↔
  [0x21d2, 954, 954, 954, 954, 1000, 1000, 1000, 1000], // ⇒
  [0x21d4, 1341, 1341, 1341, 1341, 1000, 1000, 1000, 1000], // ⇔
  [0x221e, 936, 951, 966, 980, 1000, 1000, 1000, 1000], // ∞
  [0x2260, 662, 668, 673, 679, 1000, 1000, 1000, 1000], // ≠
  [0x2264, 662, 668, 673, 679, 1000, 1000, 1000, 1000], // ≤
  [0x2265, 662, 668, 673, 679, 1000, 1000, 1000, 1000], // ≥
  [0x2713, 884, 884, 883, 882, 683, 683, 723, 723], // ✓
  [0x2717, 886, 885, 884, 883, 838, 838, 838, 838], // ✗
  [0x2605, 1045, 1045, 1045, 1045, 1000, 1000, 1000, 1000], // ★
  [0x2606, 1045, 1045, 1045, 1045, 1000, 1000, 1000, 1000], // ☆
  [0x25cf, 914, 914, 914, 914, 1000, 1000, 1000, 1000], // ●
  [0x25cb, 914, 914, 914, 914, 1000, 1000, 1000, 1000], // ○
  [0x25a0, 914, 914, 914, 914, 1000, 1000, 1000, 1000], // ■
  [0x25a1, 914, 914, 914, 914, 1000, 1000, 1000, 1000], // □
  [0x25b2, 1011, 1022, 1034, 1045, 1000, 1000, 1000, 1000], // ▲
  [0x25b3, 1011, 1022, 1034, 1046, 1000, 1000, 1000, 1000], // △
  [0x25bc, 1011, 1022, 1034, 1046, 1000, 1000, 1000, 1000], // ▼
  [0x25bd, 1011, 1022, 1034, 1046, 1000, 1000, 1000, 1000], // ▽
  [0x25c6, 1051, 1054, 1057, 1060, 1000, 1000, 1000, 1000], // ◆
  [0x25c7, 1051, 1054, 1057, 1060, 1000, 1000, 1000, 1000], // ◇
]

const FULL_WIDTH = 1000
const HALF_WIDTH = 500
const HANGUL_WIDTH = 920
const EMOJI_WIDTH = 1043

interface MetricsProfile {
  /** Advances for U+0000–U+00FF per weight index (C0/C1 controls stay 0). */
  readonly latin: readonly Uint16Array[]
  /** Advances per weight index for measured symbols outside Latin-1. */
  readonly symbols: ReadonlyMap<number, readonly number[]>
  /**
   * Advance for letters of scripts without a table entry (Greek, Cyrillic, …):
   * the mean of the Latin letters A–Z and a–z at that weight.
   */
  readonly letterFallback: readonly number[]
}

function letterFallback(latin: readonly Uint16Array[]): number[] {
  return latin.map((table) => {
    let sum = 0
    for (let code = 0x41; code <= 0x5a; code++) sum += table[code]! + table[code + 0x20]!
    return sum / 52
  })
}

function buildProfile(font: FontKey): MetricsProfile {
  const offset = font === 'inter' ? 1 : 1 + WEIGHT_KEYS.length
  const latin = WEIGHT_KEYS.map((weight) => {
    const table = new Uint16Array(0x100)
    LATIN_ADVANCES[font][weight].split(' ').forEach((value, index) => {
      table[index < 95 ? 0x20 + index : 0xa0 + index - 95] = Number(value)
    })
    return table
  })
  const symbols = new Map(
    SYMBOL_ADVANCES.map((row) => [row[0]!, row.slice(offset, offset + WEIGHT_KEYS.length)] as const),
  )
  return { latin, symbols, letterFallback: letterFallback(latin) }
}

/** Per-character maximum of two profiles, for font families without a table. */
function widestProfile(a: MetricsProfile, b: MetricsProfile): MetricsProfile {
  const latin = a.latin.map((table, weight) =>
    table.map((value, code) => Math.max(value, b.latin[weight]![code]!)),
  )
  const symbols = new Map(
    [...a.symbols].map(([code, values]) => [
      code,
      values.map((value, weight) => Math.max(value, b.symbols.get(code)![weight]!)),
    ] as const),
  )
  return { latin, symbols, letterFallback: letterFallback(latin) }
}

const INTER_PROFILE = buildProfile('inter')
const NOTO_PROFILE = buildProfile('noto')
const WIDEST_PROFILE = widestProfile(INTER_PROFILE, NOTO_PROFILE)

/** Profile used by `measureTextWidth`; Inter (the default `font`) outside a render scope. */
let activeProfile: MetricsProfile = INTER_PROFILE

function profileFor(fontFamily: string): MetricsProfile {
  const family = (fontFamily.split(',')[0] ?? '').trim().replace(/^['"]|['"]$/g, '').toLowerCase()
  if (family === 'inter' || family === 'inter variable') return INTER_PROFILE
  if (/^noto sans (cjk )?jp\b/.test(family)) return NOTO_PROFILE
  return WIDEST_PROFILE
}

/**
 * Run `render` with text measured for `fontFamily` (the `font` render option).
 *
 * Rendering is synchronous, so the selection is a scope around one render
 * call. The previous selection is restored even when `render` throws, and
 * nested scopes (a render inside a render) unwind in order.
 */
export function withFontMetrics<T>(fontFamily: string, render: () => T): T {
  const previous = activeProfile
  activeProfile = profileFor(fontFamily)
  try {
    return render()
  } finally {
    activeProfile = previous
  }
}

/** Index into the per-weight tables: the nearest measured weight. */
function weightIndex(fontWeight: number): number {
  if (fontWeight < 450) return 0
  if (fontWeight < 550) return 1
  if (fontWeight < 650) return 2
  return 3
}

/** Zero-advance code points: combining marks, zero-width joiners, variation selectors. */
function isZeroWidth(code: number): boolean {
  return (
    (code >= 0x0300 && code <= 0x036f) ||
    (code >= 0x1ab0 && code <= 0x1aff) ||
    (code >= 0x1dc0 && code <= 0x1dff) ||
    (code >= 0x200b && code <= 0x200f) ||
    code === 0x2060 ||
    (code >= 0x20d0 && code <= 0x20ff) ||
    (code >= 0xfe00 && code <= 0xfe0f) ||
    (code >= 0xfe20 && code <= 0xfe2f) ||
    (code >= 0xe0100 && code <= 0xe01ef)
  )
}

/** Half-width katakana, half-width Hangul and half-width symbol forms. */
function isHalfwidth(code: number): boolean {
  return (code >= 0xff61 && code <= 0xffdc) || (code >= 0xffe8 && code <= 0xffee)
}

function isHangul(code: number): boolean {
  return (code >= 0x1100 && code <= 0x115f) || (code >= 0xac00 && code <= 0xd7af)
}

/** CJK scripts, CJK punctuation and full-width forms: 1 em in both stacks. */
function isFullwidth(code: number): boolean {
  return (
    (code >= 0x2e80 && code <= 0x2fdf) || // CJK Radicals, Kangxi Radicals
    (code >= 0x3000 && code <= 0x33ff) || // CJK punctuation, kana, Bopomofo, enclosed, compatibility
    (code >= 0x3400 && code <= 0x4dbf) || // CJK Extension A
    (code >= 0x4e00 && code <= 0x9fff) || // CJK Unified Ideographs
    (code >= 0xf900 && code <= 0xfaff) || // CJK Compatibility Ideographs
    (code >= 0xfe30 && code <= 0xfe4f) || // CJK Compatibility Forms
    (code >= 0xff01 && code <= 0xff60) || // Full-width ASCII
    (code >= 0xffe0 && code <= 0xffe6) || // Full-width symbols
    code >= 0x20000 // CJK Extension B and beyond
  )
}

/**
 * Arrows, mathematical operators, technical symbols, box drawing, geometric
 * shapes, miscellaneous symbols and dingbats: the CJK font draws them 1 em wide.
 */
function isCjkAmbiguousSymbol(code: number): boolean {
  return code >= 0x2190 && code <= 0x27bf
}

const EMOJI_REGEX = /\p{Emoji_Presentation}|\p{Extended_Pictographic}/u

/** Advance of one code point in 1/1000 em. */
function advance(profile: MetricsProfile, code: number, char: string, weight: number): number {
  if (code < 0x100) return profile.latin[weight]![code]!
  const symbol = profile.symbols.get(code)
  if (symbol) return symbol[weight]!
  if (isZeroWidth(code)) return 0
  if (isHalfwidth(code)) return HALF_WIDTH
  if (isHangul(code)) return HANGUL_WIDTH
  if (isFullwidth(code)) return FULL_WIDTH
  if (EMOJI_REGEX.test(char)) return EMOJI_WIDTH
  if (isCjkAmbiguousSymbol(code)) return FULL_WIDTH
  // Precomposed letters outside Latin-1 (Ā, Ő, …) take their base letter's advance.
  const base = char.normalize('NFD').codePointAt(0)!
  if (base < 0x100) return profile.latin[weight]![base]!
  return profile.letterFallback[weight]!
}

/**
 * Measure the pixel width of a single line of text.
 *
 * @param text - The text to measure (newlines are not line breaks here)
 * @param fontSize - Font size in pixels
 * @param fontWeight - CSS font weight; snapped to the nearest of 400/500/600/700
 * @returns Width in pixels
 */
export function measureTextWidth(text: string, fontSize: number, fontWeight: number): number {
  const profile = activeProfile
  const weight = weightIndex(fontWeight)
  let total = 0
  for (const char of text) total += advance(profile, char.codePointAt(0)!, char, weight)
  return (total * fontSize) / 1000
}

// ============================================================================
// Multi-line Text Measurement
// ============================================================================
/** Standard line height ratio for multi-line text (1.3 = 130% of font size) */
export const LINE_HEIGHT_RATIO = 1.3

/** Metrics for multi-line text measurement */
export interface MultilineMetrics {
  /** Maximum line width in pixels */
  width: number
  /** Total height in pixels (lines × lineHeight) */
  height: number
  /** Individual lines after splitting */
  lines: string[]
  /** Computed line height in pixels */
  lineHeight: number
}

/**
 * Measure multi-line text dimensions.
 *
 * Splits text on newlines and returns the maximum width across all lines,
 * total height based on line count, and the split lines for rendering.
 *
 * @param text - The text to measure (may contain \n)
 * @param fontSize - Font size in pixels
 * @param fontWeight - Font weight (affects width slightly)
 * @returns Metrics including width, height, lines array, and lineHeight
 */
export function measureMultilineText(
  text: string,
  fontSize: number,
  fontWeight: number
): MultilineMetrics {
  const lines = text.split('\n')
  const lineHeight = fontSize * LINE_HEIGHT_RATIO

  // Width = max of all line widths
  let maxWidth = 0
  for (const line of lines) {
    const plain = line.replace(/<\/?(?:b|strong|i|em|u|s|del)\s*>/gi, '')
    const w = measureTextWidth(plain, fontSize, fontWeight)
    if (w > maxWidth) maxWidth = w
  }

  return {
    width: maxWidth,
    height: lines.length * lineHeight,
    lines,
    lineHeight,
  }
}

/** Mermaid's default maximum width (px) of a node label line before it wraps. */
export const NODE_LABEL_WRAP_WIDTH = 200

const FORMAT_TAG = /<\/?(?:b|strong|i|em|u|s|del)\s*>/i
const FULLWIDTH_BREAK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/

/**
 * Wrap each line of `text` so no line is wider than `maxWidth`, breaking at
 * spaces and between CJK characters (a single word wider than `maxWidth`
 * stays whole). Lines with inline formatting tags are left as they are,
 * because a tag pair split across lines would lose its styling.
 */
export function wrapText(text: string, fontSize: number, fontWeight: number, maxWidth: number): string {
  return text
    .split('\n')
    .map((line) => {
      if (FORMAT_TAG.test(line) || measureTextWidth(line, fontSize, fontWeight) <= maxWidth) return line
      // Tokens: words with their trailing space, or single CJK characters.
      const tokens = line.match(/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]+\s*|\s+/g) ?? [line]
      const out: string[] = []
      let current = ''
      for (const token of tokens) {
        const candidate = current + token
        if (current && measureTextWidth(candidate.trimEnd(), fontSize, fontWeight) > maxWidth) {
          out.push(current.trimEnd())
          current = FULLWIDTH_BREAK.test(token) ? token : token.trimStart()
        } else {
          current = candidate
        }
      }
      if (current.trim()) out.push(current.trimEnd())
      return out.join('\n')
    })
    .join('\n')
}
