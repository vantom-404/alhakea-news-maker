import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  CloudUpload, 
  Download, 
  ImagePlus, 
  RefreshCcw, 
  Sparkles, 
  Trash2, 
  ZoomIn, 
  ZoomOut,
  Undo2,
  Redo2,
  CheckCircle2,
  Columns,
  Rows2,
  Layers,
  Square,
  Type,
  Minus,
  Plus,
  Move,
  AlignCenter,
  AlignJustify,
  Bold,
  RotateCcw,
  Sun,
  Moon,
  MoveVertical,
  Palette,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';

const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 1600;
const IMAGE_CLIP_HEIGHT = 1110;

const DEFAULT_ARTICLE = `أكد مساعد مدير هيئة تشجيع الاستثمار المباشر محمد ملا يعقوب أن قمة AIM تمثل منصة مهمة لتعزيز التعاون وتبادل الخبرات الاستثمارية بين الدول والمؤسسات.`;

const DEFAULT_LINE_1 = 'مساعد مدير هيئة تشجيع الاستثمار المباشر محمد ملا يعقوب';
const DEFAULT_LINE_2 = 'قمة «AIM» منصة لتعزيز';
const DEFAULT_LINE_3 = 'التعاون وتبادل الخبرات الاستثمارية';

export const DEFAULT_LINE1_COLOR = '#050505';
export const DEFAULT_LINE2_COLOR = '#d51717';
export const DEFAULT_LINE3_COLOR = '#050505';

export const LINE_COLOR_PRESETS = [
  { name: 'أسود داكن', color: '#050505' },
  { name: 'أحمر الحقيقة', color: '#d51717' },
  { name: 'كحلي', color: '#1e3a8a' },
  { name: 'أخضر زمردي', color: '#047857' },
  { name: 'عنبري / ذهبي', color: '#b45309' },
  { name: 'قرمزي', color: '#991b1b' },
  { name: 'رمادي داكن', color: '#475569' },
  { name: 'أبيض ناصع', color: '#ffffff' },
];

const STOP_WORDS = new Set(
  'في من على إلى عن أن إن كان كانت يكون تكون هذا هذه ذلك التي الذي الذين ما مع تم وقد كما بعد قبل بين لدى خلال عبر حيث حول ضمن هو هي هم هن'.split(' ')
);

// Letters that do not connect to subsequent Arabic letters
const NON_CONNECTING = new Set('اأإآدذرزوىؤءة'.split(''));

// Cache loaded images
const imageCache = new Map<string, HTMLImageElement>();
function loadImage(src: string): Promise<HTMLImageElement> {
  if (imageCache.has(src)) {
    return Promise.resolve(imageCache.get(src)!);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

// Arabic Tatweel / Kashida justification algorithm
function justifyWithKashida(ctx: CanvasRenderingContext2D, text: string, targetWidth: number): string {
  const clean = text.replace(/ـ/g, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return clean;

  const candidateWords = words.map((word, wordIndex) => {
    const chars = Array.from(word);
    const gaps = chars.map((char, charIndex) => ({
      char,
      index: charIndex,
      next: chars[charIndex + 1]
    })).filter(({ char, next }) => 
      next &&
      /[\u0621-\u064A]/.test(char) &&
      /[\u0621-\u064A]/.test(next) &&
      !NON_CONNECTING.has(char) &&
      !(char === 'ا' && next === 'ل') &&
      !(char === 'ل' && next === 'ا')
    ).map(({ index }) => index + 1);

    return { wordIndex, word, gaps };
  }).filter(({ word, gaps }) => word.length >= 4 && gaps.length > 0);

  if (!candidateWords.length) return clean;

  const targetIndexes = [Math.floor(words.length * 0.25), Math.floor(words.length * 0.7)];
  const selectedCandidates: typeof candidateWords = [];

  targetIndexes.forEach(targetIdx => {
    const candidate = candidateWords
      .filter(c => !selectedCandidates.some(s => s.wordIndex === c.wordIndex))
      .sort((a, b) => Math.abs(a.wordIndex - targetIdx) - Math.abs(b.wordIndex - targetIdx))[0];
    if (candidate) selectedCandidates.push(candidate);
  });

  const slots = selectedCandidates.map(c => ({
    wordIndex: c.wordIndex,
    gap: c.gaps[Math.floor(c.gaps.length / 2)],
    count: 0
  }));

  const buildText = () => words.map((w, wIdx) => {
    const slot = slots.find(s => s.wordIndex === wIdx);
    if (!slot || slot.count === 0) return w;
    const chars = Array.from(w);
    chars.splice(slot.gap, 0, 'ـ'.repeat(slot.count));
    return chars.join('');
  }).join(' ');

  let currentText = buildText();
  for (let i = 0; i < 180 && ctx.measureText(currentText).width < targetWidth - 4; i++) {
    const slot = slots[i % slots.length];
    slot.count++;
    const nextText = buildText();
    if (ctx.measureText(nextText).width > targetWidth) {
      slot.count--;
      break;
    }
    currentText = nextText;
  }

  return currentText;
}

function drawJustifiedLine(ctx: CanvasRenderingContext2D, text: string, y: number, targetWidth: number, rightX: number, extraThickness = 0) {
  const justified = justifyWithKashida(ctx, text, targetWidth);
  ctx.save();
  ctx.textAlign = 'right';
  if (extraThickness > 0) {
    ctx.lineWidth = extraThickness * 2.0;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.strokeText(justified, rightX, y);
  }
  ctx.fillText(justified, rightX, y);
  ctx.restore();
}

function partitionIntoLines(text: string, count = 3): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return ['', '', ''];
  const avgLen = words.reduce((acc, w) => acc + w.length + 1, 0) / count;
  const result: string[] = [];
  let current: string[] = [];
  let currentLen = 0;

  words.forEach(w => {
    if (result.length < count - 1 && current.length && (currentLen + w.length + 1 > avgLen)) {
      result.push(current.join(' '));
      current = [];
      currentLen = 0;
    }
    current.push(w);
    currentLen += w.length + 1;
  });

  result.push(current.join(' '));
  while (result.length < count) result.push('');
  return result.slice(0, count);
}

function splitIntoThreeLines(ctx: CanvasRenderingContext2D, text: string): [string, string, string] {
  const words = text.replace(/ـ/g, '').trim().split(/\s+/).filter(Boolean);
  const fallback = partitionIntoLines(text, 3) as [string, string, string];
  if (words.length < 3) return fallback;

  let bestSplit = fallback;
  let bestScore = Infinity;

  for (let i = 1; i < words.length - 1; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const line1 = words.slice(0, i).join(' ');
      const line2 = words.slice(i, j).join(' ');
      const line3 = words.slice(j).join(' ');

      ctx.font = "400 60px AlQabas, Cairo, sans-serif";
      const w1 = ctx.measureText(line1).width;

      ctx.font = "700 100px AlQabas, Cairo, sans-serif";
      const w2 = ctx.measureText(line2).width;
      const w3 = ctx.measureText(line3).width;

      if (w1 > 1100 || w2 > 1100 || w3 > 1100) continue;

      const score = Math.abs(w2 - w3) + (2200 - w2 - w3) * 0.35;
      if (score < bestScore) {
        bestScore = score;
        bestSplit = [line1, line2, line3];
      }
    }
  }

  return bestSplit;
}

function heuristicSummarize(article: string): string {
  const cleaned = article.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const sentences = cleaned.split(/(?<=[.!؟؛])\s+/).filter(Boolean);
  if (sentences.length <= 1) {
    return cleaned.length > 190 ? `${cleaned.slice(0, 187).trim()}…` : cleaned;
  }

  const tokens = cleaned.match(/[\p{L}\p{N}«»+]+/gu) ?? [];
  const freq = new Map<string, number>();

  tokens.forEach(tok => {
    const word = tok.replace(/[«»]/g, '');
    if (word.length > 2 && !STOP_WORDS.has(word)) {
      freq.set(word, (freq.get(word) ?? 0) + 1);
    }
  });

  const scored = sentences.map((sentence, index) => {
    const sTokens: string[] = Array.from(sentence.match(/[\p{L}\p{N}«»+]+/gu) || []);
    let tokenScoreSum = 0;
    for (const t of sTokens) {
      const cleanToken = t.replace(/[«»]/g, '');
      tokenScoreSum += freq.get(cleanToken) ?? 0;
    }
    const score = tokenScoreSum / Math.max(sTokens.length, 1);
    return { sentence, index, score };
  });

  const top = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(2, scored.length))
    .sort((a, b) => a.index - b.index)
    .map(s => s.sentence.replace(/[.!؟؛]+$/g, ''))
    .join(' — ');

  return top.length > 190 ? `${top.slice(0, 187).trim()}…` : top;
}

export type ImageFilterType = 'none' | 'portrait' | 'darker' | 'landscape' | 'faded' | 'warm' | 'bw';

export interface FilterPreset {
  id: ImageFilterType;
  label: string;
  enLabel: string;
  css: string;
  description: string;
}

export const IMAGE_FILTERS: FilterPreset[] = [
  { id: 'none', label: 'طبيعي', enLabel: 'Normal', css: 'none', description: 'الصورة الأصلية دون أي تعديل' },
  { id: 'portrait', label: 'بورتريه', enLabel: 'Portraits', css: 'contrast(1.08) brightness(1.04) saturate(1.12)', description: 'تحسين ملامح الوجه وتفاصيل البشرة' },
  { id: 'darker', label: 'داكن', enLabel: 'Darker', css: 'brightness(0.88) contrast(1.22) saturate(1.05)', description: 'ظلال أعمق وأجواء إخبارية درامية' },
  { id: 'landscape', label: 'ميداني', enLabel: 'Landscape', css: 'contrast(1.15) saturate(1.3) brightness(1.02)', description: 'تشبع لوني وتفاصيل للمشاهد الخارجية' },
  { id: 'faded', label: 'باهت صحفي', enLabel: 'Faded', css: 'contrast(0.92) brightness(1.06) saturate(0.82) sepia(0.08)', description: 'طابع توثيقي صحفي كلاسيكي مطفي' },
  { id: 'warm', label: 'دافئ', enLabel: 'Warm', css: 'sepia(0.18) saturate(1.15) brightness(1.02) contrast(1.05)', description: 'إضاءة ذهبية دافئة' },
  { id: 'bw', label: 'أبيض وأسود', enLabel: 'B&W', css: 'grayscale(100%) contrast(1.2) brightness(0.98)', description: 'توثيق صحفي أحادي بالأبيض والأسود' },
];

export function getFilterCss(filter?: ImageFilterType): string {
  if (!filter || filter === 'none') return 'none';
  const found = IMAGE_FILTERS.find(f => f.id === filter);
  return found ? found.css : 'none';
}

interface ImageSlot {
  src: string | null;
  name: string;
  zoom: number; // 100 to 180
  panX: number; // 0 to 100
  panY: number; // 0 to 100
  filter: ImageFilterType;
}

type LayoutMode = 'blend-v' | 'split-v' | 'split-h' | 'single';

interface HistorySnapshot {
  article: string;
  line1: string;
  line2: string;
  line3: string;
  line1Color?: string;
  line2Color?: string;
  line3Color?: string;
  line1FontSize: number;
  headlineFontSize: number;
  lineGap1: number;
  lineGap2: number;
  line1OffsetX: number;
  line1OffsetY: number;
  headlineOffsetX: number;
  headlineOffsetY: number;
  textOffsetX?: number;
  textOffsetY?: number;
  textAlignMode: 'justified' | 'center';
  line1Thickness: number;
  headlineThickness: number;
  layoutMode: LayoutMode;
  image1: ImageSlot;
  image2: ImageSlot;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputSlot1Ref = useRef<HTMLInputElement>(null);
  const fileInputSlot2Ref = useRef<HTMLInputElement>(null);

  // Dark Mode state (persisted in localStorage)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('alhaqea_theme');
      if (saved) return saved === 'dark';
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const toggleTheme = () => {
    setIsDarkMode(prev => {
      const next = !prev;
      try {
        localStorage.setItem('alhaqea_theme', next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Core state
  const [article, setArticle] = useState(DEFAULT_ARTICLE);
  const [line1, setLine1] = useState(DEFAULT_LINE_1);
  const [line2, setLine2] = useState(DEFAULT_LINE_2);
  const [line3, setLine3] = useState(DEFAULT_LINE_3);

  // Line Colors (Color Picker لكل سطر بشكل منفصل)
  const [line1Color, setLine1Color] = useState<string>(DEFAULT_LINE1_COLOR);
  const [line2Color, setLine2Color] = useState<string>(DEFAULT_LINE2_COLOR);
  const [line3Color, setLine3Color] = useState<string>(DEFAULT_LINE3_COLOR);

  // Text font size controls
  const [line1FontSize, setLine1FontSize] = useState<number>(60);
  const [headlineFontSize, setHeadlineFontSize] = useState<number>(100);

  // Text line spacing controls (التباعد بين السطر 1 و 2 وبين السطر 2 و 3)
  const [lineGap1, setLineGap1] = useState<number>(0); // التباعد بين السطر الأول والسطر الثاني (-30 إلى +60 بكسل)
  const [lineGap2, setLineGap2] = useState<number>(0); // التباعد بين السطر الثاني والسطر الثالث (-30 إلى +60 بكسل)

  // Separate position offsets for Line 1 vs Headlines (السطر الثاني والسطر الثالث)
  const [line1OffsetX, setLine1OffsetX] = useState<number>(0);
  const [line1OffsetY, setLine1OffsetY] = useState<number>(0);
  const [headlineOffsetX, setHeadlineOffsetX] = useState<number>(0);
  const [headlineOffsetY, setHeadlineOffsetY] = useState<number>(0);

  const [textAlignMode, setTextAlignMode] = useState<'justified' | 'center'>('justified');
  const [line1Thickness, setLine1Thickness] = useState<number>(0); // سمك السطر الأول: 0 عادي، 1: +1، 2: +2، 3: +3، 4: +4
  const [headlineThickness, setHeadlineThickness] = useState<number>(0); // سمك السطرين 2 و 3: 0 عادي، 1: +1، 2: +2، 3: +3، 4: +4
  
  // Text dragging state & target
  const [isDraggingText, setIsDraggingText] = useState<'line1' | 'headline' | false>(false);
  const [hoveredTextTarget, setHoveredTextTarget] = useState<'line1' | 'headline' | null>(null);

  // Image layout: 'single' (صورة واحدة - افتراضي), 'blend-v' (صورتان فوق بعض كدمج ناعم), 'split-v' (صورتان فوق بعض بفاصل), 'split-h' (صورتان جنباً إلى جنب)
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('single');
  const [activeImageSlot, setActiveImageSlot] = useState<1 | 2>(1);

  // Two image slots with visual filter support
  const [image1, setImage1] = useState<ImageSlot>({
    src: null,
    name: '',
    zoom: 100,
    panX: 50,
    panY: 50,
    filter: 'none'
  });

  const [image2, setImage2] = useState<ImageSlot>({
    src: null,
    name: '',
    zoom: 100,
    panX: 50,
    panY: 50,
    filter: 'none'
  });

  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [draggedSlot, setDraggedSlot] = useState<1 | 2 | null>(null);
  const [isDropActive, setIsDropActive] = useState(false);

  // Download & Status state
  const [downloadFormat, setDownloadFormat] = useState<'png' | 'jpg'>('png');
  const [statusMessage, setStatusMessage] = useState('التصميم جاهز للتنزيل');

  // Bounds & Drag refs
  const excessBounds1Ref = useRef({ x: 0, y: 0 });
  const excessBounds2Ref = useRef({ x: 0, y: 0 });
  const pointerStartRef = useRef<
    | {
        type: 'image';
        slot: 1 | 2;
        x: number;
        y: number;
        px: number;
        py: number;
      }
    | {
        type: 'text';
        target: 'line1' | 'headline';
        x: number;
        y: number;
        initX: number;
        initY: number;
      }
    | null
  >(null);
  const renderCounterRef = useRef(0);

  // Robust History (Undo / Redo) Management
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const isNavigatingHistoryRef = useRef<boolean>(false);

  const getSnapshot = useCallback((override?: Partial<HistorySnapshot>): HistorySnapshot => ({
    article: override?.article ?? article,
    line1: override?.line1 ?? line1,
    line2: override?.line2 ?? line2,
    line3: override?.line3 ?? line3,
    line1Color: override?.line1Color ?? line1Color,
    line2Color: override?.line2Color ?? line2Color,
    line3Color: override?.line3Color ?? line3Color,
    line1FontSize: override?.line1FontSize ?? line1FontSize,
    headlineFontSize: override?.headlineFontSize ?? headlineFontSize,
    lineGap1: override?.lineGap1 ?? lineGap1,
    lineGap2: override?.lineGap2 ?? lineGap2,
    line1OffsetX: override?.line1OffsetX ?? line1OffsetX,
    line1OffsetY: override?.line1OffsetY ?? line1OffsetY,
    headlineOffsetX: override?.headlineOffsetX ?? headlineOffsetX,
    headlineOffsetY: override?.headlineOffsetY ?? headlineOffsetY,
    textAlignMode: override?.textAlignMode ?? textAlignMode,
    line1Thickness: override?.line1Thickness ?? line1Thickness,
    headlineThickness: override?.headlineThickness ?? headlineThickness,
    layoutMode: override?.layoutMode ?? layoutMode,
    image1: override?.image1 ? { ...override.image1 } : { ...image1 },
    image2: override?.image2 ? { ...override.image2 } : { ...image2 }
  }), [
    article, line1, line2, line3, line1Color, line2Color, line3Color, line1FontSize, headlineFontSize,
    lineGap1, lineGap2, line1OffsetX, line1OffsetY, headlineOffsetX, headlineOffsetY, textAlignMode,
    line1Thickness, headlineThickness, layoutMode, image1, image2
  ]);

  // Initial Snapshot on component mount
  useEffect(() => {
    if (history.length === 0) {
      const initial: HistorySnapshot = {
        article: DEFAULT_ARTICLE,
        line1: DEFAULT_LINE_1,
        line2: DEFAULT_LINE_2,
        line3: DEFAULT_LINE_3,
        line1Color: DEFAULT_LINE1_COLOR,
        line2Color: DEFAULT_LINE2_COLOR,
        line3Color: DEFAULT_LINE3_COLOR,
        line1FontSize: 60,
        headlineFontSize: 100,
        lineGap1: 0,
        lineGap2: 0,
        line1OffsetX: 0,
        line1OffsetY: 0,
        headlineOffsetX: 0,
        headlineOffsetY: 0,
        textAlignMode: 'justified',
        line1Thickness: 0,
        headlineThickness: 0,
        layoutMode: 'single',
        image1: { src: null, name: '', zoom: 100, panX: 50, panY: 50, filter: 'none' },
        image2: { src: null, name: '', zoom: 100, panX: 50, panY: 50, filter: 'none' }
      };
      setHistory([initial]);
      setHistoryIndex(0);
    }
  }, []);

  // Record a change into history
  const recordHistory = useCallback((override?: Partial<HistorySnapshot>) => {
    if (isNavigatingHistoryRef.current) return;
    const snap = getSnapshot(override);

    setHistory(prev => {
      const truncated = prev.slice(0, historyIndex + 1);
      if (truncated.length > 0) {
        const last = truncated[truncated.length - 1];
        if (JSON.stringify(last) === JSON.stringify(snap)) {
          return prev;
        }
      }
      const next = [...truncated, snap].slice(-50);
      setHistoryIndex(next.length - 1);
      return next;
    });
  }, [getSnapshot, historyIndex]);

  // Alias pushHistory for backward compatibility
  const pushHistory = recordHistory;

  // Apply a snapshot to state
  const applySnapshot = (target: HistorySnapshot) => {
    isNavigatingHistoryRef.current = true;
    setArticle(target.article);
    setLine1(target.line1);
    setLine2(target.line2);
    setLine3(target.line3);
    setLine1Color(target.line1Color ?? DEFAULT_LINE1_COLOR);
    setLine2Color(target.line2Color ?? DEFAULT_LINE2_COLOR);
    setLine3Color(target.line3Color ?? DEFAULT_LINE3_COLOR);
    setLine1FontSize(target.line1FontSize ?? 60);
    setHeadlineFontSize(target.headlineFontSize ?? 100);
    setLineGap1(target.lineGap1 ?? 0);
    setLineGap2(target.lineGap2 ?? 0);
    setLine1OffsetX(target.line1OffsetX ?? target.textOffsetX ?? 0);
    setLine1OffsetY(target.line1OffsetY ?? target.textOffsetY ?? 0);
    setHeadlineOffsetX(target.headlineOffsetX ?? target.textOffsetX ?? 0);
    setHeadlineOffsetY(target.headlineOffsetY ?? target.textOffsetY ?? 0);
    setTextAlignMode(target.textAlignMode ?? 'justified');
    setLine1Thickness(target.line1Thickness ?? 0);
    setHeadlineThickness(target.headlineThickness ?? 0);
    setLayoutMode(target.layoutMode ?? 'single');
    setImage1({ ...target.image1, filter: target.image1?.filter || 'none' });
    setImage2({ ...target.image2, filter: target.image2?.filter || 'none' });

    setTimeout(() => {
      isNavigatingHistoryRef.current = false;
    }, 60);
  };

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    const targetIndex = historyIndex - 1;
    const target = history[targetIndex];
    if (!target) return;
    applySnapshot(target);
    setHistoryIndex(targetIndex);
    setStatusMessage('تم التراجع');
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1 || historyIndex === -1) return;
    const targetIndex = historyIndex + 1;
    const target = history[targetIndex];
    if (!target) return;
    applySnapshot(target);
    setHistoryIndex(targetIndex);
    setStatusMessage('تمت الإعادة');
  }, [history, historyIndex]);

  // Global Keyboard Shortcuts for Undo (Ctrl+Z) & Redo (Ctrl+Shift+Z or Ctrl+Y)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTextInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          if (!isTextInput) {
            e.preventDefault();
            redo();
          }
        } else {
          if (!isTextInput) {
            e.preventDefault();
            undo();
          }
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (!isTextInput) {
          e.preventDefault();
          redo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  const applyHeadlineSplit = (text: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const [l1, l2, l3] = splitIntoThreeLines(ctx, text);
    setLine1(l1);
    setLine2(l2);
    setLine3(l3);
    recordHistory({ line1: l1, line2: l2, line3: l3 });
  };

  // Render Canvas
  const renderCanvas = useCallback(async () => {
    const renderId = ++renderCounterRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      await Promise.all([
        document.fonts.load('400 60px AlQabas'),
        document.fonts.load('700 100px AlQabas')
      ]);
    } catch {
      // Continue if fonts take longer
    }

    let img1Res: HTMLImageElement | null = null;
    let img2Res: HTMLImageElement | null = null;
    let logoImg: HTMLImageElement | null = null;
    let footerImg: HTMLImageElement | null = null;

    try {
      const isTwoImages = layoutMode !== 'single';
      const [i1, i2, l, f] = await Promise.all([
        image1.src ? loadImage(image1.src) : Promise.resolve(null),
        (isTwoImages && image2.src) ? loadImage(image2.src) : Promise.resolve(null),
        loadImage('/brand/alhakea-logo.png'),
        loadImage('/brand/footer-strip.png')
      ]);
      img1Res = i1;
      img2Res = i2;
      logoImg = l;
      footerImg = f;
    } catch (e) {
      console.error("Asset load error:", e);
    }

    if (renderId !== renderCounterRef.current) return;

    const width = CANVAS_WIDTH;
    const clipHeight = IMAGE_CLIP_HEIGHT;

    // 1. Clear background
    ctx.clearRect(0, 0, width, CANVAS_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, CANVAS_HEIGHT);

    // 2. Render Image(s)
    excessBounds1Ref.current = { x: 0, y: 0 };
    excessBounds2Ref.current = { x: 0, y: 0 };

    if (layoutMode === 'single') {
      // Single full image layout (1200 x 1110)
      if (img1Res) {
        const scaleFactor = Math.max(width / img1Res.width, clipHeight / img1Res.height) * (image1.zoom / 100);
        const drawW = img1Res.width * scaleFactor;
        const drawH = img1Res.height * scaleFactor;
        const excessY = Math.max(drawH - clipHeight, 0);
        const excessX = Math.max(drawW - width, 0);

        excessBounds1Ref.current = { x: excessX, y: excessY };

        const drawX = -excessX * (image1.panX / 100);
        const drawY = -excessY * (image1.panY / 100);

        const filterCss = getFilterCss(image1.filter);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, clipHeight);
        ctx.clip();
        if (filterCss !== 'none') {
          ctx.filter = filterCss;
        }
        ctx.drawImage(img1Res, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        // Empty placeholder
        ctx.save();
        ctx.fillStyle = '#1c1c1c';
        ctx.fillRect(0, 0, width, clipHeight);
        ctx.fillStyle = '#6b7280';
        ctx.font = '700 42px AlQabas, Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('اسحب صورة هنا أو اضغط للاختيار', width / 2, clipHeight / 2);
        ctx.restore();
      }
    } else if (layoutMode === 'blend-v') {
      // صورتان فوق بعض كدمج انسيابي (Vertical Smooth Blend Mode)
      // Top image spans from y: 0 to around 680
      // Bottom image spans from y: 430 to 1110
      // Blend zone is between y: 430 and y: 680 (250px smooth gradient transition)
      const topHeight = 680;
      const bottomAreaTop = 430;
      const bottomHeight = clipHeight - bottomAreaTop; // 680

      // 1. Draw Bottom Image (Slot 2)
      if (img2Res) {
        const scaleFactor2 = Math.max(width / img2Res.width, bottomHeight / img2Res.height) * (image2.zoom / 100);
        const drawW2 = img2Res.width * scaleFactor2;
        const drawH2 = img2Res.height * scaleFactor2;
        const excessY2 = Math.max(drawH2 - bottomHeight, 0);
        const excessX2 = Math.max(drawW2 - width, 0);

        excessBounds2Ref.current = { x: excessX2, y: excessY2 };

        const drawX2 = -excessX2 * (image2.panX / 100);
        const drawY2 = bottomAreaTop - excessY2 * (image2.panY / 100);

        const filterCss2 = getFilterCss(image2.filter);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, bottomAreaTop, width, bottomHeight);
        ctx.clip();
        if (filterCss2 !== 'none') {
          ctx.filter = filterCss2;
        }
        ctx.drawImage(img2Res, drawX2, drawY2, drawW2, drawH2);
        ctx.restore();
      } else {
        excessBounds2Ref.current = { x: 0, y: 0 };
        ctx.save();
        ctx.fillStyle = '#27272a';
        ctx.fillRect(0, bottomAreaTop, width, bottomHeight);
        ctx.fillStyle = '#71717a';
        ctx.font = '700 32px AlQabas, Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('الصورة السفلية (أسفل)', width / 2, bottomAreaTop + bottomHeight / 2);
        ctx.restore();
      }

      // 2. Draw Top Image (Slot 1) onto offscreen canvas and fade bottom edge
      let drawW1 = width;
      let drawH1 = topHeight;
      let drawX1 = 0;
      let drawY1 = 0;

      if (img1Res) {
        const scaleFactor1 = Math.max(width / img1Res.width, topHeight / img1Res.height) * (image1.zoom / 100);
        drawW1 = img1Res.width * scaleFactor1;
        drawH1 = img1Res.height * scaleFactor1;
        const excessY1 = Math.max(drawH1 - topHeight, 0);
        const excessX1 = Math.max(drawW1 - width, 0);

        excessBounds1Ref.current = { x: excessX1, y: excessY1 };

        drawX1 = -excessX1 * (image1.panX / 100);
        drawY1 = -excessY1 * (image1.panY / 100);
      } else {
        excessBounds1Ref.current = { x: 0, y: 0 };
      }

      const blendCanvas = document.createElement('canvas');
      blendCanvas.width = width;
      blendCanvas.height = topHeight;
      const bCtx = blendCanvas.getContext('2d');
      if (bCtx) {
        if (img1Res) {
          const filterCss1 = getFilterCss(image1.filter);
          if (filterCss1 !== 'none') {
            bCtx.filter = filterCss1;
          }
          bCtx.drawImage(img1Res, drawX1, drawY1, drawW1, drawH1);
          bCtx.filter = 'none';
        } else {
          bCtx.fillStyle = '#1f1f1f';
          bCtx.fillRect(0, 0, width, topHeight);
          bCtx.fillStyle = '#71717a';
          bCtx.font = '700 32px AlQabas, Cairo, sans-serif';
          bCtx.textAlign = 'center';
          bCtx.textBaseline = 'middle';
          bCtx.fillText('الصورة العلوية (أعلى)', width / 2, bottomAreaTop / 2);
        }

        // Seamless alpha fade out: fully visible up to 430, fading out to 0 at 680
        const maskGrad = bCtx.createLinearGradient(0, bottomAreaTop, 0, topHeight);
        maskGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        maskGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
        bCtx.globalCompositeOperation = 'destination-out';
        bCtx.fillStyle = maskGrad;
        bCtx.fillRect(0, bottomAreaTop, width, topHeight - bottomAreaTop);

        // Draw blended top layer onto main canvas
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, topHeight);
        ctx.clip();
        ctx.drawImage(blendCanvas, 0, 0);
        ctx.restore();
      }
    } else if (layoutMode === 'split-v') {
      // Split Vertical mode: Two images stacked top and bottom (Top: slot 1, Bottom: slot 2)
      const halfHeight = 553; // (1110 - 4) / 2 = 553

      // Top image (slot 1) - y: 0 to 553, x: 0 to 1200
      if (img1Res) {
        const scaleFactor = Math.max(width / img1Res.width, halfHeight / img1Res.height) * (image1.zoom / 100);
        const drawW = img1Res.width * scaleFactor;
        const drawH = img1Res.height * scaleFactor;
        const excessY = Math.max(drawH - halfHeight, 0);
        const excessX = Math.max(drawW - width, 0);

        excessBounds1Ref.current = { x: excessX, y: excessY };

        const drawX = -excessX * (image1.panX / 100);
        const drawY = -excessY * (image1.panY / 100);

        const filterCss1 = getFilterCss(image1.filter);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, halfHeight);
        ctx.clip();
        if (filterCss1 !== 'none') {
          ctx.filter = filterCss1;
        }
        ctx.drawImage(img1Res, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#1f1f1f';
        ctx.fillRect(0, 0, width, halfHeight);
        ctx.fillStyle = '#71717a';
        ctx.font = '700 32px AlQabas, Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('الصورة العلوية (أعلى)', width / 2, halfHeight / 2);
        ctx.restore();
      }

      // Bottom image (slot 2) - y: 557 to 1110, x: 0 to 1200
      if (img2Res) {
        const scaleFactor = Math.max(width / img2Res.width, halfHeight / img2Res.height) * (image2.zoom / 100);
        const drawW = img2Res.width * scaleFactor;
        const drawH = img2Res.height * scaleFactor;
        const excessY = Math.max(drawH - halfHeight, 0);
        const excessX = Math.max(drawW - width, 0);

        excessBounds2Ref.current = { x: excessX, y: excessY };

        const drawX = -excessX * (image2.panX / 100);
        const drawY = 557 - excessY * (image2.panY / 100);

        const filterCss2 = getFilterCss(image2.filter);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 557, width, halfHeight);
        ctx.clip();
        if (filterCss2 !== 'none') {
          ctx.filter = filterCss2;
        }
        ctx.drawImage(img2Res, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#27272a';
        ctx.fillRect(0, 557, width, halfHeight);
        ctx.fillStyle = '#71717a';
        ctx.font = '700 32px AlQabas, Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('الصورة السفلية (أسفل)', width / 2, 557 + halfHeight / 2);
        ctx.restore();
      }

      // Horizontal divider line between top and bottom images (4px crisp white)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 553, width, 4);
    } else {
      // Split Horizontal mode: Two images side-by-side (Right: slot 1, Left: slot 2)
      const halfWidth = 598; // 600 - 2 for separator

      // Right image (slot 1) - x: 602 to 1200
      if (img1Res) {
        const scaleFactor = Math.max(halfWidth / img1Res.width, clipHeight / img1Res.height) * (image1.zoom / 100);
        const drawW = img1Res.width * scaleFactor;
        const drawH = img1Res.height * scaleFactor;
        const excessY = Math.max(drawH - clipHeight, 0);
        const excessX = Math.max(drawW - halfWidth, 0);

        excessBounds1Ref.current = { x: excessX, y: excessY };

        const drawX = 602 - excessX * (image1.panX / 100);
        const drawY = -excessY * (image1.panY / 100);

        const filterCss1 = getFilterCss(image1.filter);
        ctx.save();
        ctx.beginPath();
        ctx.rect(602, 0, halfWidth, clipHeight);
        ctx.clip();
        if (filterCss1 !== 'none') {
          ctx.filter = filterCss1;
        }
        ctx.drawImage(img1Res, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#1f1f1f';
        ctx.fillRect(602, 0, halfWidth, clipHeight);
        ctx.fillStyle = '#71717a';
        ctx.font = '700 32px AlQabas, Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('الصورة الأولى (اليمين)', 602 + halfWidth / 2, clipHeight / 2);
        ctx.restore();
      }

      // Left image (slot 2) - x: 0 to 598
      if (img2Res) {
        const scaleFactor = Math.max(halfWidth / img2Res.width, clipHeight / img2Res.height) * (image2.zoom / 100);
        const drawW = img2Res.width * scaleFactor;
        const drawH = img2Res.height * scaleFactor;
        const excessY = Math.max(drawH - clipHeight, 0);
        const excessX = Math.max(drawW - halfWidth, 0);

        excessBounds2Ref.current = { x: excessX, y: excessY };

        const drawX = 0 - excessX * (image2.panX / 100);
        const drawY = -excessY * (image2.panY / 100);

        const filterCss2 = getFilterCss(image2.filter);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, halfWidth, clipHeight);
        ctx.clip();
        if (filterCss2 !== 'none') {
          ctx.filter = filterCss2;
        }
        ctx.drawImage(img2Res, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#27272a';
        ctx.fillRect(0, 0, halfWidth, clipHeight);
        ctx.fillStyle = '#71717a';
        ctx.font = '700 32px AlQabas, Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('الصورة الثانية (اليسار)', halfWidth / 2, clipHeight / 2);
        ctx.restore();
      }

      // Divider Line between images (4px crisp white)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(598, 0, 4, clipHeight);
    }

    // 3. Brand Logo (Top Right)
    if (logoImg) {
      ctx.drawImage(logoImg, 963, 46, 187, 139);
    }

    // 4. Gray separator bar
    ctx.fillStyle = '#d5d5d5';
    ctx.fillRect(0, clipHeight, width, 12);

    // 5. White text card area
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 1122, width, 375);

    // 6. Draw 3 Lines of Text (Line 1 separate movement & deep black; Lines 2 & 3 separate movement)
    const lines: [string, string, string] = [line1, line2, line3];
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';
    const fontFam = 'AlQabas, Tahoma, Arial, sans-serif';

    const line1Y = 1186 + line1OffsetY - lineGap1;
    const headline2Y = 1284 + headlineOffsetY;
    const headline3Y = 1404 + headlineOffsetY + lineGap2;

    const line1CenterX = (width / 2) + line1OffsetX;
    const headlineCenterX = (width / 2) + headlineOffsetX;

    // Line 1 (Context - باستخدام لون السطر الأول المختار)
    ctx.save();
    ctx.fillStyle = line1Color;
    ctx.font = `400 ${line1FontSize}px ${fontFam}`;
    ctx.textAlign = 'center';
    if (line1Thickness > 0) {
      ctx.lineWidth = line1Thickness * 1.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = ctx.fillStyle;
      ctx.strokeText(lines[0], line1CenterX, line1Y, 1080);
    }
    ctx.fillText(lines[0], line1CenterX, line1Y, 1080);
    ctx.restore();

    // Line 2 (Headline 1 - باستخدام لون السطر الثاني المختار)
    ctx.save();
    ctx.fillStyle = line2Color;
    ctx.font = `700 ${headlineFontSize}px ${fontFam}`;
    if (textAlignMode === 'center') {
      ctx.textAlign = 'center';
      if (headlineThickness > 0) {
        ctx.lineWidth = headlineThickness * 2.0;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = ctx.fillStyle;
        ctx.strokeText(lines[1], headlineCenterX, headline2Y, 1120);
      }
      ctx.fillText(lines[1], headlineCenterX, headline2Y, 1120);
    } else {
      drawJustifiedLine(ctx, lines[1], headline2Y, 1100, 1150 + headlineOffsetX, headlineThickness);
    }
    ctx.restore();

    // Line 3 (Headline 2 - باستخدام لون السطر الثالث المختار)
    ctx.save();
    ctx.fillStyle = line3Color;
    ctx.font = `700 ${headlineFontSize}px ${fontFam}`;
    if (textAlignMode === 'center') {
      ctx.textAlign = 'center';
      if (headlineThickness > 0) {
        ctx.lineWidth = headlineThickness * 2.0;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = ctx.fillStyle;
        ctx.strokeText(lines[2], headlineCenterX, headline3Y, 1120);
      }
      ctx.fillText(lines[2], headlineCenterX, headline3Y, 1120);
    } else {
      drawJustifiedLine(ctx, lines[2], headline3Y, 1100, 1150 + headlineOffsetX, headlineThickness);
    }
    ctx.restore();

    // 7. Footer Strip Graphic
    if (footerImg) {
      ctx.drawImage(footerImg, 0, 1497, width, 103);
    }

    setStatusMessage('التصميم جاهز للتنزيل');
  }, [
    image1, image2, layoutMode, 
    line1, line2, line3,
    line1Color, line2Color, line3Color,
    line1FontSize, headlineFontSize, 
    lineGap1, lineGap2, 
    line1OffsetX, line1OffsetY, headlineOffsetX, headlineOffsetY, 
    textAlignMode, line1Thickness, headlineThickness
  ]);

  useEffect(() => {
    renderCanvas().catch(err => {
      console.error(err);
      setStatusMessage('تعذر تحديث المعاينة — تحقق من الصورة');
    });
  }, [renderCanvas]);

  // Load an image file into a specific slot
  const loadFileIntoSlot = (file: File, slot: 1 | 2) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const updated: ImageSlot = {
        src: String(reader.result),
        name: file.name,
        zoom: 100,
        panX: 50,
        panY: 50,
        filter: 'none'
      };
      if (slot === 1) {
        setImage1(updated);
        recordHistory({ image1: updated });
      } else {
        setImage2(updated);
        recordHistory({ image2: updated });
      }
      setStatusMessage(`تم تحديث الصورة ${slot === 1 ? 'الأولى' : 'الثانية'}`);
    };
    reader.readAsDataURL(file);
  };

  // Handle files when dropped or selected from input
  const handleFilesInput = (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(f => f.type.startsWith('image/'));
    if (!files.length) return;

    if (files.length >= 2) {
      // User provided 2 images: automatically enable split-v (two stacked images) if in single mode
      if (layoutMode === 'single') {
        setLayoutMode('split-v');
      }
      loadFileIntoSlot(files[0], 1);
      loadFileIntoSlot(files[1], 2);
      setActiveImageSlot(1);
    } else {
      // 1 image provided
      if (layoutMode !== 'single') {
        loadFileIntoSlot(files[0], activeImageSlot);
      } else {
        loadFileIntoSlot(files[0], 1);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDropActive(false);
    if (e.dataTransfer.files) {
      handleFilesInput(e.dataTransfer.files);
    }
  };

  // Image manipulation for active slot
  const currentSlotData = activeImageSlot === 1 ? image1 : image2;
  const setCurrentSlotData = (updater: (prev: ImageSlot) => ImageSlot) => {
    if (activeImageSlot === 1) {
      setImage1(prev => {
        const next = updater(prev);
        recordHistory({ image1: next });
        return next;
      });
    } else {
      setImage2(prev => {
        const next = updater(prev);
        recordHistory({ image2: next });
        return next;
      });
    }
  };

  const setImageFilterForSlot = (slot: 1 | 2, filter: ImageFilterType) => {
    if (slot === 1) {
      setImage1(prev => {
        const next = { ...prev, filter };
        recordHistory({ image1: next });
        return next;
      });
    } else {
      setImage2(prev => {
        const next = { ...prev, filter };
        recordHistory({ image2: next });
        return next;
      });
    }
    const filterObj = IMAGE_FILTERS.find(f => f.id === filter);
    setStatusMessage(`تم تطبيق فلتر "${filterObj?.label || filter}" على الصورة ${slot === 1 ? 'الأولى' : 'الثانية'}`);
  };

  const resetImagePan = () => {
    setCurrentSlotData(prev => ({
      ...prev,
      zoom: 100,
      panX: 50,
      panY: 50
    }));
  };

  const deleteCurrentSlotImage = () => {
    setCurrentSlotData(() => ({
      src: null,
      name: '',
      zoom: 100,
      panX: 50,
      panY: 50,
      filter: 'none'
    }));
  };

  const zoomIn = () => {
    if (currentSlotData.zoom >= 180) return;
    setCurrentSlotData(prev => ({
      ...prev,
      zoom: Math.min(180, prev.zoom + 5)
    }));
  };

  const zoomOut = () => {
    if (currentSlotData.zoom <= 100) return;
    setCurrentSlotData(prev => ({
      ...prev,
      zoom: Math.max(100, prev.zoom - 5)
    }));
  };

  // Pointer dragging on canvas for panning and moving text independently
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickYRatio = (e.clientY - rect.top) / rect.height;
    const clickXRatio = (e.clientX - rect.left) / rect.width;
    const canvasY = clickYRatio * CANVAS_HEIGHT;

    // 1. Drag text in card area (canvasY >= 1110 and <= 1500)
    if (canvasY >= 1110 && canvasY <= 1500) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);

      // Distinguish between Line 1 (Context) vs Headline (Line 2 & 3)
      // Line 1 is centered at 1186, Headline 1 is at 1284. Midpoint is approx 1235
      const midpoint = 1235 + (line1OffsetY + headlineOffsetY) / 2;
      const target: 'line1' | 'headline' = canvasY < midpoint ? 'line1' : 'headline';

      pointerStartRef.current = {
        type: 'text',
        target,
        x: e.clientX,
        y: e.clientY,
        initX: target === 'line1' ? line1OffsetX : headlineOffsetX,
        initY: target === 'line1' ? line1OffsetY : headlineOffsetY
      };
      setIsDraggingText(target);
      return;
    }

    if (clickYRatio > IMAGE_CLIP_HEIGHT / CANVAS_HEIGHT) return;

    // 2. Drag image slot
    let targetSlot: 1 | 2 = 1;

    if (layoutMode === 'split-v' || layoutMode === 'blend-v') {
      // Top image is upper half, bottom image is lower half
      targetSlot = canvasY < 555 ? 1 : 2;
      setActiveImageSlot(targetSlot);
    } else if (layoutMode === 'split-h') {
      // Left side is slot 2, Right side is slot 1
      targetSlot = clickXRatio < 0.5 ? 2 : 1;
      setActiveImageSlot(targetSlot);
    }

    const slotData = targetSlot === 1 ? image1 : image2;
    if (!slotData.src) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStartRef.current = {
      type: 'image',
      slot: targetSlot,
      x: e.clientX,
      y: e.clientY,
      px: slotData.panX,
      py: slotData.panY
    };
    setIsDraggingImage(true);
    setDraggedSlot(targetSlot);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const canvasY = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;

    if (!pointerStartRef.current) {
      if (canvasY >= 1110 && canvasY <= 1500) {
        const midpoint = 1235 + (line1OffsetY + headlineOffsetY) / 2;
        setHoveredTextTarget(canvasY < midpoint ? 'line1' : 'headline');
      } else {
        setHoveredTextTarget(null);
      }
      return;
    }

    const start = pointerStartRef.current;

    // Handle text dragging independently
    if (start.type === 'text') {
      const scaleX = CANVAS_WIDTH / rect.width;
      const scaleY = CANVAS_HEIGHT / rect.height;
      const deltaCanvasX = (e.clientX - start.x) * scaleX;
      const deltaCanvasY = (e.clientY - start.y) * scaleY;

      const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
      const newX = Math.round(clamp(start.initX + deltaCanvasX, -350, 350));
      const newY = Math.round(clamp(start.initY + deltaCanvasY, -90, 90));

      if (start.target === 'line1') {
        setLine1OffsetX(newX);
        setLine1OffsetY(newY);
      } else {
        setHeadlineOffsetX(newX);
        setHeadlineOffsetY(newY);
      }
      return;
    }

    // Handle image dragging
    const clamp = (v: number) => Math.min(100, Math.max(0, v));
    const excess = start.slot === 1 ? excessBounds1Ref.current : excessBounds2Ref.current;

    let newPanX = start.px;
    let newPanY = start.py;

    if (excess.x > 0) {
      const scaleX = CANVAS_WIDTH / rect.width;
      const deltaCanvasX = (e.clientX - start.x) * scaleX;
      newPanX = clamp(start.px - (deltaCanvasX / excess.x) * 100);
    }

    if (excess.y > 0) {
      const scaleY = CANVAS_HEIGHT / rect.height;
      const deltaCanvasY = (e.clientY - start.y) * scaleY;
      newPanY = clamp(start.py - (deltaCanvasY / excess.y) * 100);
    }

    if (start.slot === 1) {
      setImage1(prev => ({ ...prev, panX: newPanX, panY: newPanY }));
    } else {
      setImage2(prev => ({ ...prev, panX: newPanX, panY: newPanY }));
    }
  };

  const handlePointerUp = () => {
    if (pointerStartRef.current) {
      recordHistory();
      pointerStartRef.current = null;
      setIsDraggingImage(false);
      setIsDraggingText(false);
      setDraggedSlot(null);
    }
  };

  // Text formatting, centering and thickness actions
  const handleFormatAndCenter = () => {
    const l1 = line1.trim().replace(/\s+/g, ' ');
    const l2 = line2.trim().replace(/\s+/g, ' ');
    const l3 = line3.trim().replace(/\s+/g, ' ');
    setLine1(l1);
    setLine2(l2);
    setLine3(l3);
    setLine1OffsetX(0);
    setLine1OffsetY(0);
    setHeadlineOffsetX(0);
    setHeadlineOffsetY(0);
    setTextAlignMode('center');
    recordHistory({
      line1: l1,
      line2: l2,
      line3: l3,
      line1OffsetX: 0,
      line1OffsetY: 0,
      headlineOffsetX: 0,
      headlineOffsetY: 0,
      textAlignMode: 'center'
    });
    setStatusMessage('تم تنسيق النص وتوسيطه بدقة');
  };

  // تحريك السطر الأول (Line 1) المستقل
  const nudgeLine1 = (dx: number, dy: number) => {
    const nx = Math.min(350, Math.max(-350, line1OffsetX + dx));
    const ny = Math.min(90, Math.max(-90, line1OffsetY + dy));
    setLine1OffsetX(nx);
    setLine1OffsetY(ny);
    recordHistory({ line1OffsetX: nx, line1OffsetY: ny });
  };

  const handleResetLine1Position = () => {
    setLine1OffsetX(0);
    setLine1OffsetY(0);
    recordHistory({ line1OffsetX: 0, line1OffsetY: 0 });
    setStatusMessage('تمت إعادة موضع السطر الأول للافتراضي');
  };

  // تحريك السطر الثاني والثالث (Headline) المستقل
  const nudgeHeadline = (dx: number, dy: number) => {
    const nx = Math.min(350, Math.max(-350, headlineOffsetX + dx));
    const ny = Math.min(90, Math.max(-90, headlineOffsetY + dy));
    setHeadlineOffsetX(nx);
    setHeadlineOffsetY(ny);
    recordHistory({ headlineOffsetX: nx, headlineOffsetY: ny });
  };

  const handleResetHeadlinePosition = () => {
    setHeadlineOffsetX(0);
    setHeadlineOffsetY(0);
    recordHistory({ headlineOffsetX: 0, headlineOffsetY: 0 });
    setStatusMessage('تمت إعادة موضع العنوان الرئيسي للافتراضي');
  };

  const handleResetAllTextPositions = () => {
    setLine1OffsetX(0);
    setLine1OffsetY(0);
    setHeadlineOffsetX(0);
    setHeadlineOffsetY(0);
    recordHistory({ line1OffsetX: 0, line1OffsetY: 0, headlineOffsetX: 0, headlineOffsetY: 0 });
    setStatusMessage('تمت إعادة موضع كافة الأسطر إلى المنتصف');
  };

  // سمك السطر الأول (Line 1)
  const handleIncreaseLine1Thickness = () => {
    const next = line1Thickness >= 4 ? 0 : line1Thickness + 1;
    setLine1Thickness(next);
    recordHistory({ line1Thickness: next });
    setStatusMessage('تم زيادة سمك السطر الأول');
  };

  const handleDecreaseLine1Thickness = () => {
    const next = Math.max(0, line1Thickness - 1);
    setLine1Thickness(next);
    recordHistory({ line1Thickness: next });
    setStatusMessage('تم تقليل سمك السطر الأول');
  };

  // سمك العنوان الرئيسي (السطر الثاني والسطر الثالث)
  const handleIncreaseHeadlineThickness = () => {
    const next = headlineThickness >= 4 ? 0 : headlineThickness + 1;
    setHeadlineThickness(next);
    recordHistory({ headlineThickness: next });
    setStatusMessage('تم زيادة سمك العنوان الرئيسي (السطران 2 و 3)');
  };

  const handleDecreaseHeadlineThickness = () => {
    const next = Math.max(0, headlineThickness - 1);
    setHeadlineThickness(next);
    recordHistory({ headlineThickness: next });
    setStatusMessage('تم تقليل سمك العنوان الرئيسي (السطران 2 و 3)');
  };

  // التحكم في التباعد بين الأسطر (Line Gaps)
  const handleIncreaseGap1 = () => {
    const next = Math.min(60, lineGap1 + 4);
    setLineGap1(next);
    recordHistory({ lineGap1: next });
    setStatusMessage('تم زيادة التباعد بين السطر ١ و ٢');
  };

  const handleDecreaseGap1 = () => {
    const next = Math.max(-30, lineGap1 - 4);
    setLineGap1(next);
    recordHistory({ lineGap1: next });
    setStatusMessage('تم تقليل التباعد بين السطر ١ و ٢');
  };

  const handleIncreaseGap2 = () => {
    const next = Math.min(60, lineGap2 + 4);
    setLineGap2(next);
    recordHistory({ lineGap2: next });
    setStatusMessage('تم زيادة التباعد بين السطر ٢ و ٣');
  };

  const handleDecreaseGap2 = () => {
    const next = Math.max(-30, lineGap2 - 4);
    setLineGap2(next);
    recordHistory({ lineGap2: next });
    setStatusMessage('تم تقليل التباعد بين السطر ٢ و ٣');
  };

  const handleResetGaps = () => {
    setLineGap1(0);
    setLineGap2(0);
    recordHistory({ lineGap1: 0, lineGap2: 0 });
    setStatusMessage('تمت إعادة ضبط تباعد الأسطر للافتراضي');
  };

  // Summarize actions
  const handleSummarize = () => {
    const summary = heuristicSummarize(article);
    if (!summary) {
      setStatusMessage('اكتب نص الخبر أولًا');
      return;
    }
    applyHeadlineSplit(summary);
    setStatusMessage('تم اختصار الخبر وتنسيقه');
  };

  const handleResetLineColors = () => {
    setLine1Color(DEFAULT_LINE1_COLOR);
    setLine2Color(DEFAULT_LINE2_COLOR);
    setLine3Color(DEFAULT_LINE3_COLOR);
    recordHistory({
      line1Color: DEFAULT_LINE1_COLOR,
      line2Color: DEFAULT_LINE2_COLOR,
      line3Color: DEFAULT_LINE3_COLOR
    });
    setStatusMessage('تمت استعادة ألوان الأسطر الافتراضية');
  };

  // Reset to default sample
  const handleResetToSample = () => {
    const sample: HistorySnapshot = {
      article: DEFAULT_ARTICLE,
      line1: DEFAULT_LINE_1,
      line2: DEFAULT_LINE_2,
      line3: DEFAULT_LINE_3,
      line1Color: DEFAULT_LINE1_COLOR,
      line2Color: DEFAULT_LINE2_COLOR,
      line3Color: DEFAULT_LINE3_COLOR,
      line1FontSize: 60,
      headlineFontSize: 100,
      lineGap1: 0,
      lineGap2: 0,
      line1OffsetX: 0,
      line1OffsetY: 0,
      headlineOffsetX: 0,
      headlineOffsetY: 0,
      textAlignMode: 'justified',
      line1Thickness: 0,
      headlineThickness: 0,
      layoutMode: 'single',
      image1: {
        src: null,
        name: '',
        zoom: 100,
        panX: 50,
        panY: 50,
        filter: 'none'
      },
      image2: {
        src: null,
        name: '',
        zoom: 100,
        panX: 50,
        panY: 50,
        filter: 'none'
      }
    };
    setArticle(sample.article);
    setLine1(sample.line1);
    setLine2(sample.line2);
    setLine3(sample.line3);
    setLine1Color(DEFAULT_LINE1_COLOR);
    setLine2Color(DEFAULT_LINE2_COLOR);
    setLine3Color(DEFAULT_LINE3_COLOR);
    setLine1FontSize(sample.line1FontSize);
    setHeadlineFontSize(sample.headlineFontSize);
    setLineGap1(0);
    setLineGap2(0);
    setLine1OffsetX(0);
    setLine1OffsetY(0);
    setHeadlineOffsetX(0);
    setHeadlineOffsetY(0);
    setTextAlignMode(sample.textAlignMode);
    setLine1Thickness(0);
    setHeadlineThickness(0);
    setLayoutMode('single');
    setActiveImageSlot(1);
    setImage1(sample.image1);
    setImage2(sample.image2);
    recordHistory(sample);
    setStatusMessage('تمت إعادة الضبط بنجاح (نمط صورة واحدة افتراضي)');
  };

  const handleClearText = () => {
    pushHistory();
    setArticle('');
    setLine1('');
    setLine2('');
    setLine3('');
    setStatusMessage('تم مسح النص');
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      await renderCanvas();
    } catch {
      setStatusMessage('تعذر تجهيز التصميم للتنزيل');
      return;
    }

    canvas.toBlob(
      blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `alhakea-news-${Date.now()}.${downloadFormat}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatusMessage('تم تنزيل التصميم بجودة 1200 × 1600');
      },
      downloadFormat === 'png' ? 'image/png' : 'image/jpeg',
      downloadFormat === 'jpg' ? 0.92 : undefined
    );
  };

  const isHoveringText = hoveredTextTarget !== null;

  return (
    <main className={`min-h-screen transition-colors duration-200 ${isDarkMode ? 'bg-[#121214] text-[#f4f4f5]' : 'bg-[#f4f4f3] text-[#171717]'}`} dir="rtl">
      {/* Top Header */}
      <header className={`border-b transition-colors ${isDarkMode ? 'border-white/10 bg-[#1a1a1e]' : 'border-black/10 bg-white'}`}>
        <div className="mx-auto flex max-w-[1500px] items-center justify-between px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <img 
              src="/brand/alhakea-logo.png" 
              alt="الحقيقة" 
              className="h-[58px] w-auto object-contain"
            />
            <div className={`hidden border-r pr-3 sm:block ${isDarkMode ? 'border-white/10' : 'border-black/10'}`}>
              <h1 className="text-lg font-black tracking-tight">صانع الخبر</h1>
              <p className={`text-sm ${isDarkMode ? 'text-zinc-400' : 'text-black/50'}`}>اختصار وتصميم في خطوة واحدة</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition ${
                isDarkMode 
                  ? 'border-white/15 bg-[#25252b] text-amber-300 hover:bg-[#2d2d34]' 
                  : 'border-black/10 bg-white text-zinc-700 hover:bg-black/5 hover:text-black'
              }`}
              title={isDarkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع المظلم'}
              aria-label={isDarkMode ? 'الوضع الفاتح' : 'الوضع المظلم'}
            >
              {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Undo */}
            <button
              type="button"
              onClick={undo}
              disabled={historyIndex <= 0}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition disabled:opacity-30 ${
                isDarkMode 
                  ? 'border-white/10 bg-[#25252b] text-zinc-300 hover:bg-[#2e2e36] hover:text-white' 
                  : 'border-black/10 bg-white text-black/70 hover:bg-black/5 hover:text-black'
              }`}
              title="تراجع (Ctrl+Z)"
              aria-label="تراجع"
            >
              <Undo2 className="h-4 w-4" />
            </button>

            {/* Redo */}
            <button
              type="button"
              onClick={redo}
              disabled={historyIndex >= history.length - 1 || historyIndex === -1}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition disabled:opacity-30 ${
                isDarkMode 
                  ? 'border-white/10 bg-[#25252b] text-zinc-300 hover:bg-[#2e2e36] hover:text-white' 
                  : 'border-black/10 bg-white text-black/70 hover:bg-black/5 hover:text-black'
              }`}
              title="إعادة (Ctrl+Shift+Z / Ctrl+Y)"
              aria-label="إعادة"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            {/* Reset */}
            <button
              type="button"
              onClick={handleResetToSample}
              className={`flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
                isDarkMode 
                  ? 'text-zinc-300 hover:bg-white/5 hover:text-white' 
                  : 'text-black/75 hover:bg-black/5 hover:text-black'
              }`}
            >
              <RefreshCcw className="h-4 w-4" />
              بداية جديدة
            </button>
          </div>
        </div>
      </header>

      {/* Main Grid Section */}
      <section className="mx-auto grid max-w-[1500px] gap-6 px-5 py-6 lg:grid-cols-[minmax(360px,0.85fr)_minmax(520px,1.15fr)] lg:px-8 lg:py-8">
        {/* Controls Column */}
        <aside className="order-2 flex min-w-0 flex-col gap-5 lg:order-1">
          {/* Step 1: صورة الخبر */}
          <div className={`rounded-3xl border p-5 sm:p-6 transition-colors ${
            isDarkMode 
              ? 'border-white/10 bg-[#1c1c20] shadow-[0_12px_35px_rgba(0,0,0,.4)]' 
              : 'border-black/10 bg-white shadow-[0_12px_35px_rgba(20,20,20,.06)]'
          }`}>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d51717] text-sm font-black text-white">
                  ١
                </span>
                <div>
                  <h2 className="font-black text-base">صورة الخبر</h2>
                  <p className={`text-xs ${isDarkMode ? 'text-zinc-400' : 'text-black/50'}`}>
                    صورة واحدة (افتراضي) أو صورتين (فوق بعض / جنباً إلى جنب)
                  </p>
                </div>
              </div>

              {/* Mode Toggle: 4 Modes (Single Image is Default) */}
              <div className={`flex flex-wrap items-center rounded-xl p-1 border gap-1 ${
                isDarkMode ? 'bg-black/40 border-white/10' : 'bg-black/5 border-black/5'
              }`}>
                {/* 1. Single Image */}
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('single');
                    setActiveImageSlot(1);
                    recordHistory({ layoutMode: 'single' });
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    layoutMode === 'single'
                      ? isDarkMode ? 'bg-[#2b2b33] text-white shadow-sm' : 'bg-white text-black shadow-sm'
                      : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-black/65 hover:text-black'
                  }`}
                  title="صورة واحدة كاملة (الوضع الافتراضي)"
                >
                  <Square className="h-3.5 w-3.5" />
                  صورة واحدة
                </button>

                {/* 2. Blend-v */}
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('blend-v');
                    recordHistory({ layoutMode: 'blend-v' });
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    layoutMode === 'blend-v'
                      ? isDarkMode ? 'bg-[#2b2b33] text-[#ff4b4b] shadow-sm' : 'bg-white text-[#d51717] shadow-sm'
                      : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-black/65 hover:text-black'
                  }`}
                  title="صورتان فوق بعض كدمج انسيابي تدريجي"
                >
                  <Layers className="h-3.5 w-3.5" />
                  صورتان فوق بعض كدمج
                </button>

                {/* 3. Split-v */}
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('split-v');
                    recordHistory({ layoutMode: 'split-v' });
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    layoutMode === 'split-v'
                      ? isDarkMode ? 'bg-[#2b2b33] text-[#ff4b4b] shadow-sm' : 'bg-white text-[#d51717] shadow-sm'
                      : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-black/65 hover:text-black'
                  }`}
                  title="صورتان فوق بعض مع فاصل أبيض"
                >
                  <Rows2 className="h-3.5 w-3.5" />
                  صورتان بفاصل
                </button>

                {/* 4. Split-h */}
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('split-h');
                    recordHistory({ layoutMode: 'split-h' });
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    layoutMode === 'split-h'
                      ? isDarkMode ? 'bg-[#2b2b33] text-[#ff4b4b] shadow-sm' : 'bg-white text-[#d51717] shadow-sm'
                      : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-black/65 hover:text-black'
                  }`}
                  title="صورتان جنباً إلى جنب (يمين ويسار)"
                >
                  <Columns className="h-3.5 w-3.5" />
                  صورتان جنباً لجنب
                </button>
              </div>
            </div>

            {/* Split / Blend Mode Tabs if in 2-images mode */}
            {layoutMode !== 'single' && (
              <div className={`mb-3 flex items-center gap-2 border-b pb-3 ${
                isDarkMode ? 'border-white/10' : 'border-black/10'
              }`}>
                <span className={`text-xs font-bold ${isDarkMode ? 'text-zinc-400' : 'text-black/50'}`}>التحكم في:</span>
                <button
                  type="button"
                  onClick={() => setActiveImageSlot(1)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                    activeImageSlot === 1
                      ? 'bg-[#d51717] text-white border-[#d51717]'
                      : isDarkMode 
                      ? 'bg-[#25252b] text-zinc-300 border-white/10 hover:bg-[#2e2e36]' 
                      : 'bg-white text-black/70 border-black/10 hover:bg-black/5'
                  }`}
                >
                  {layoutMode === 'split-v' || layoutMode === 'blend-v' ? 'الصورة العلوية (أعلى)' : 'الصورة الأولى (اليمين)'} {image1.src ? '✓' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImageSlot(2)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                    activeImageSlot === 2
                      ? 'bg-[#d51717] text-white border-[#d51717]'
                      : isDarkMode 
                      ? 'bg-[#25252b] text-zinc-300 border-white/10 hover:bg-[#2e2e36]' 
                      : 'bg-white text-black/70 border-black/10 hover:bg-black/5'
                  }`}
                >
                  {layoutMode === 'split-v' || layoutMode === 'blend-v' ? 'الصورة السفلية (أسفل)' : 'الصورة الثانية (اليسار)'} {image2.src ? '✓' : ''}
                </button>
              </div>
            )}

            {/* Drag & Drop Area */}
            <div
              onDragEnter={e => { e.preventDefault(); setIsDropActive(true); }}
              onDragOver={e => e.preventDefault()}
              onDragLeave={() => setIsDropActive(false)}
              onDrop={handleDrop}
              onClick={() => {
                if (layoutMode !== 'single' && activeImageSlot === 2) {
                  fileInputSlot2Ref.current?.click();
                } else {
                  fileInputRef.current?.click();
                }
              }}
              className={`group flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-4 transition ${
                isDropActive 
                  ? isDarkMode ? 'border-[#d51717] bg-red-950/30' : 'border-[#d51717] bg-red-50'
                  : isDarkMode
                  ? 'border-white/15 bg-[#25252b] hover:border-[#d51717]/60'
                  : 'border-black/15 bg-[#fafafa] hover:border-[#d51717]/50'
              }`}
            >
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[#d51717] shadow-sm ${
                isDarkMode ? 'bg-[#2d2d35]' : 'bg-white'
              }`}>
                <CloudUpload className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm sm:text-base">
                  {layoutMode === 'split-v' || layoutMode === 'blend-v'
                    ? `اسحب الصورة هنا أو اضغط لاختيار ${activeImageSlot === 1 ? 'الصورة العلوية' : 'الصورة السفلية'}`
                    : layoutMode === 'split-h'
                    ? `اسحب الصورة هنا أو اضغط لاختيار ${activeImageSlot === 1 ? 'الصورة الأولى (اليمين)' : 'الصورة الثانية (اليسار)'}`
                    : 'اسحب الصورة هنا أو اضغط للاختيار'}
                </p>
                <p className={`truncate text-xs mt-0.5 ${isDarkMode ? 'text-zinc-400' : 'text-black/45'}`}>
                  {layoutMode !== 'single'
                    ? (activeImageSlot === 1 
                        ? image1.name || (layoutMode === 'split-h' ? 'لم يتم اختيار الصورة الأولى' : 'لم يتم اختيار الصورة العلوية')
                        : image2.name || (layoutMode === 'split-h' ? 'لم يتم اختيار الصورة الثانية' : 'لم يتم اختيار الصورة السفلية'))
                    : (image1.name || 'يمكنك سحب صورة واحدة أو صورتين معاً (JPG أو PNG)')}
                </p>
              </div>

              {/* General Multi-file Input */}
              <input 
                ref={fileInputRef}
                hidden
                type="file"
                multiple
                accept="image/*"
                onClick={e => e.stopPropagation()}
                onChange={e => {
                  handleFilesInput(e.target.files);
                  e.target.value = '';
                }}
              />

              {/* Slot 2 Dedicated File Input */}
              <input 
                ref={fileInputSlot2Ref}
                hidden
                type="file"
                accept="image/*"
                onClick={e => e.stopPropagation()}
                onChange={e => {
                  if (e.target.files?.[0]) {
                    loadFileIntoSlot(e.target.files[0], 2);
                  }
                  e.target.value = '';
                }}
              />
            </div>

            {/* Action Buttons for Image */}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (layoutMode !== 'single' && activeImageSlot === 2) {
                    fileInputSlot2Ref.current?.click();
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                  isDarkMode 
                    ? 'border-white/10 bg-[#25252b] text-zinc-200 hover:bg-[#2e2e36]' 
                    : 'border-black/10 bg-white text-black hover:bg-black/5'
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {layoutMode === 'split-v' || layoutMode === 'blend-v'
                  ? `تغيير (${activeImageSlot === 1 ? 'الأعلى' : 'الأسفل'})`
                  : layoutMode === 'split-h'
                  ? `تغيير (${activeImageSlot === 1 ? 'اليمين' : 'اليسار'})`
                  : 'تغيير الصورة'}
              </button>

              <button
                type="button"
                disabled={!currentSlotData.src}
                onClick={deleteCurrentSlotImage}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                  isDarkMode 
                    ? 'border-white/10 bg-[#25252b] text-zinc-200 hover:bg-[#2e2e36]' 
                    : 'border-black/10 bg-white text-black hover:bg-black/5'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                حذف الصورة
              </button>

              <button
                type="button"
                disabled={!currentSlotData.src}
                onClick={resetImagePan}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                  isDarkMode 
                    ? 'border-white/10 bg-[#25252b] text-zinc-200 hover:bg-[#2e2e36]' 
                    : 'border-black/10 bg-white text-black hover:bg-black/5'
                }`}
              >
                <RefreshCcw className="h-3.5 w-3.5" />
                إعادة ضبط الموضع
              </button>

              <button
                type="button"
                disabled={!currentSlotData.src || currentSlotData.zoom >= 180}
                onClick={zoomIn}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                  isDarkMode 
                    ? 'border-white/10 bg-[#25252b] text-zinc-200 hover:bg-[#2e2e36]' 
                    : 'border-black/10 bg-white text-black hover:bg-black/5'
                }`}
              >
                <ZoomIn className="h-3.5 w-3.5" />
                تكبير ({currentSlotData.zoom}%)
              </button>

              <button
                type="button"
                disabled={!currentSlotData.src || currentSlotData.zoom <= 100}
                onClick={zoomOut}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                  isDarkMode 
                    ? 'border-white/10 bg-[#25252b] text-zinc-200 hover:bg-[#2e2e36]' 
                    : 'border-black/10 bg-white text-black hover:bg-black/5'
                }`}
              >
                <ZoomOut className="h-3.5 w-3.5" />
                تصغير
              </button>
            </div>

            {/* فلاتر وتحسين الصور (قبل التنزيل) */}
            <div className={`mt-4 rounded-2xl p-3 border ${
              isDarkMode ? 'bg-[#25252b] border-white/10' : 'bg-[#f8f8f8] border-black/5'
            }`}>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5">
                  <Palette className="h-4 w-4 text-[#d51717]" />
                  <span className={`text-xs font-bold ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                    فلاتر وتحسين الصورة (قبل التنزيل):
                  </span>
                  {layoutMode !== 'single' && (
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                      isDarkMode ? 'bg-white/10 text-zinc-300' : 'bg-black/5 text-zinc-600'
                    }`}>
                      تطبيق على: {activeImageSlot === 1 ? 'الصورة الأولى' : 'الصورة الثانية'}
                    </span>
                  )}
                </div>
                {currentSlotData.filter !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setImageFilterForSlot(activeImageSlot, 'none')}
                    className={`text-[11px] font-bold underline transition ${
                      isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-black'
                    }`}
                  >
                    إلغاء الفلتر
                  </button>
                )}
              </div>

              {/* Filter Presets Grid / Chips */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {IMAGE_FILTERS.map(f => {
                  const isActive = (currentSlotData.filter || 'none') === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={!currentSlotData.src}
                      onClick={() => setImageFilterForSlot(activeImageSlot, f.id)}
                      title={f.description}
                      className={`flex flex-col items-start px-2.5 py-1.5 rounded-xl border text-right transition disabled:opacity-40 active:scale-98 ${
                        isActive
                          ? isDarkMode
                            ? 'bg-red-950/40 border-[#d51717] text-white shadow-xs'
                            : 'bg-red-50 border-[#d51717] text-[#d51717] shadow-xs'
                          : isDarkMode
                          ? 'bg-[#1c1c20] border-white/10 text-zinc-300 hover:bg-[#2e2e36] hover:text-white'
                          : 'bg-white border-black/10 text-zinc-800 hover:bg-black/5'
                      }`}
                    >
                      <span className="text-xs font-bold flex items-center gap-1">
                        {f.label}
                        {isActive && <span className="h-1.5 w-1.5 rounded-full bg-[#d51717]" />}
                      </span>
                      <span className={`text-[10px] ${isActive ? 'text-[#d51717]' : isDarkMode ? 'text-zinc-400' : 'text-zinc-500'}`}>
                        {f.enLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`mt-3 flex items-center gap-2 text-xs p-2 rounded-xl border ${
              isDarkMode 
                ? 'text-zinc-400 bg-white/[0.03] border-white/5' 
                : 'text-black/55 bg-black/[0.02] border-black/5'
            }`}>
              <Move className="h-4 w-4 text-[#d51717] shrink-0" />
              <span>
                {layoutMode === 'split-v'
                  ? 'اسحب أي صورة مباشرة في المعاينة للأعلى أو للأسفل أو الجانبين لضبط موضعها.'
                  : layoutMode === 'split-h'
                  ? 'اسحب أي صورة مباشرة في المعاينة لتحريكها وضبط موضعها.'
                  : 'اسحب الصورة داخل المعاينة لتحريكها وتحديد مركزها.'}
              </span>
            </div>
          </div>

          {/* Step 2: نص الخبر */}
          <div className={`rounded-3xl border p-5 sm:p-6 transition-colors ${
            isDarkMode 
              ? 'border-white/10 bg-[#1c1c20] shadow-[0_12px_35px_rgba(0,0,0,.4)]' 
              : 'border-black/10 bg-white shadow-[0_12px_35px_rgba(20,20,20,.06)]'
          }`}>
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d51717] text-sm font-black text-white">
                ٢
              </span>
              <div>
                <h2 className="font-black text-base">نص الخبر</h2>
                <p className={`text-sm ${isDarkMode ? 'text-zinc-400' : 'text-black/50'}`}>ألصق الخبر كاملًا وسيتم تلخيص أهم جملة</p>
              </div>
            </div>

            <textarea
              value={article}
              onChange={e => setArticle(e.target.value)}
              placeholder="اكتب أو ألصق نص الخبر هنا…"
              className={`min-h-36 w-full resize-none rounded-2xl border p-4 text-base leading-7 outline-none focus:border-[#d51717] focus:ring-2 focus:ring-[#d51717]/15 transition font-arabic ${
                isDarkMode 
                  ? 'border-white/10 bg-[#25252b] text-white placeholder:text-zinc-500' 
                  : 'border-black/10 bg-[#fafafa] text-black placeholder:text-zinc-400'
              }`}
            />

            <div className={`mt-3 flex items-center justify-between text-xs ${
              isDarkMode ? 'text-zinc-500' : 'text-black/40'
            }`}>
              <span>{article.length} حرف</span>
              <span>أفضل نتيجة: 40–500 كلمة</span>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleSummarize}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d51717] text-base font-black text-white hover:bg-[#b70e16] shadow-sm transition active:scale-[0.99]"
              >
                <Sparkles className="h-5 w-5" />
                اختصر وصمّم
              </button>

              <button
                type="button"
                onClick={handleClearText}
                className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition ${
                  isDarkMode 
                    ? 'border-white/10 bg-[#25252b] text-zinc-200 hover:bg-[#2e2e36]' 
                    : 'border-black/10 bg-white text-black hover:bg-black/5'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                مسح النص
              </button>
            </div>
          </div>

          {/* Step 3: العنوان المختصر وأزرار التحكم في النص */}
          <div className={`rounded-3xl border p-5 sm:p-6 transition-colors ${
            isDarkMode 
              ? 'border-white/10 bg-[#1c1c20] shadow-[0_12px_35px_rgba(0,0,0,.4)]' 
              : 'border-black/10 bg-white shadow-[0_12px_35px_rgba(20,20,20,.06)]'
          }`}>
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-black text-white ${
                  isDarkMode ? 'bg-zinc-700' : 'bg-black'
                }`}>
                  ٣
                </span>
                <div>
                  <h2 className="font-black text-base">العنوان ونمط النص</h2>
                  <p className={`text-xs ${isDarkMode ? 'text-zinc-400' : 'text-black/50'}`}>
                    تعديل النص وتنسيقه وتوسيطه وزيادة السمك والتباعد بين السطور
                  </p>
                </div>
              </div>
            </div>

            {/* أزرار الإجراءات السريعة للنص: تنسيق وتوسيط + فصل سمك السطر الأول عن السطر الثاني والثالث */}
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleFormatAndCenter}
                className={`flex items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-xs sm:text-sm font-bold transition shadow-sm active:scale-[0.98] ${
                  isDarkMode 
                    ? 'bg-[#2c2c36] text-white hover:bg-[#343440] border border-white/10' 
                    : 'bg-zinc-900 text-white hover:bg-black'
                }`}
                title="تنسيق الأسطر وتوسيطها في المنتصف وإعادة ضبط الموضع"
              >
                <AlignCenter className="h-4 w-4 text-emerald-400" />
                تنسيق وتوسيط
              </button>

              <button
                type="button"
                onClick={handleIncreaseLine1Thickness}
                className={`flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-xs sm:text-sm font-bold transition active:scale-[0.98] ${
                  line1Thickness > 0
                    ? isDarkMode 
                      ? 'bg-[#2e2e38] border-white/25 text-white font-black shadow-xs' 
                      : 'bg-zinc-100 border-black/20 text-zinc-900 font-black shadow-xs'
                    : isDarkMode 
                      ? 'bg-[#25252b] border-white/10 text-zinc-300 hover:bg-[#2d2d34]' 
                      : 'bg-white border-black/10 text-zinc-700 hover:bg-black/5'
                }`}
                title="زيادة سمك السطر الأول فقط"
              >
                <Bold className="h-4 w-4 text-zinc-400" />
                سمك السطر ١
                <span className={`rounded-md px-1.5 py-0.5 text-xs font-black ${
                  isDarkMode ? 'bg-white/15 text-white' : 'bg-black/10 text-zinc-800'
                }`}>
                  {line1Thickness === 0 ? 'عادي' : `+${line1Thickness}`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleIncreaseHeadlineThickness}
                className={`flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-xs sm:text-sm font-bold transition active:scale-[0.98] ${
                  headlineThickness > 0
                    ? isDarkMode 
                      ? 'bg-red-950/40 border-[#d51717]/60 text-[#ff5757] font-black shadow-xs' 
                      : 'bg-red-50 border-[#d51717]/40 text-[#d51717] font-black shadow-xs'
                    : isDarkMode 
                      ? 'bg-[#25252b] border-white/10 text-zinc-300 hover:bg-[#2d2d34]' 
                      : 'bg-white border-black/10 text-zinc-900 hover:bg-black/5'
                }`}
                title="زيادة سمك العنوان الرئيسي (السطران 2 و 3)"
              >
                <Bold className="h-4 w-4 text-[#d51717]" />
                سمك السطر ٢ و ٣
                <span className={`rounded-md px-1.5 py-0.5 text-xs font-black ${
                  isDarkMode ? 'bg-red-500/20 text-[#ff6b6b]' : 'bg-[#d51717]/10 text-[#d51717]'
                }`}>
                  {headlineThickness === 0 ? 'عادي' : `+${headlineThickness}`}
                </span>
              </button>
            </div>

            {/* لوحة التحكم في خيارات النص (الحجم، المحاذاة، والسمك المفصول، والتباعد) */}
            <div className={`mb-5 rounded-2xl p-3.5 border space-y-3.5 ${
              isDarkMode ? 'bg-[#25252b] border-white/10' : 'bg-[#f8f8f8] border-black/5'
            }`}>
              {/* شريط أدوات المحاذاة */}
              <div className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3 ${
                isDarkMode ? 'border-white/10' : 'border-black/5'
              }`}>
                <div className="flex items-center gap-1.5">
                  <span className={`text-xs font-bold ${isDarkMode ? 'text-zinc-300' : 'text-zinc-600'}`}>المحاذاة:</span>
                  <div className={`inline-flex rounded-lg p-0.5 border ${
                    isDarkMode ? 'bg-black/40 border-white/10' : 'bg-black/5 border-black/5'
                  }`}>
                    <button
                      type="button"
                      onClick={() => {
                        setTextAlignMode('center');
                        recordHistory({ textAlignMode: 'center' });
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition ${
                        textAlignMode === 'center'
                          ? isDarkMode ? 'bg-[#34343e] text-white shadow-xs' : 'bg-white text-zinc-900 shadow-xs'
                          : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-black'
                      }`}
                      title="توسيط جميع الأسطر في المنتصف"
                    >
                      <AlignCenter className="h-3.5 w-3.5" />
                      توسيط
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTextAlignMode('justified');
                        recordHistory({ textAlignMode: 'justified' });
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition ${
                        textAlignMode === 'justified'
                          ? isDarkMode ? 'bg-[#34343e] text-white shadow-xs' : 'bg-white text-zinc-900 shadow-xs'
                          : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-black'
                      }`}
                      title="ضبط أطراف السطور بالـكشيدة الصحفية"
                    >
                      <AlignJustify className="h-3.5 w-3.5" />
                      كشيدة صحفي
                    </button>
                  </div>
                </div>

                <div className={`text-xs ${isDarkMode ? 'text-zinc-400' : 'text-black/50'}`}>
                  تحكم منفصل في سمك وتباعد كل سطر
                </div>
              </div>

              {/* التحكم المنفصل في السمك */}
              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 border-b pb-3 ${
                isDarkMode ? 'border-white/10' : 'border-black/5'
              }`}>
                {/* سمك السطر الأول */}
                <div className={`flex items-center justify-between px-3 py-2 rounded-xl border shadow-xs ${
                  isDarkMode ? 'bg-[#1c1c20] border-white/10' : 'bg-white border-black/5'
                }`}>
                  <span className={`text-xs font-bold ${isDarkMode ? 'text-zinc-300' : 'text-zinc-700'}`}>سمك السطر الأول:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={line1Thickness <= 0}
                      onClick={handleDecreaseLine1Thickness}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                        isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                      }`}
                      title="تقليل سمك السطر الأول"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className={`w-12 text-center text-xs font-black ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                      {line1Thickness === 0 ? 'عادي' : `+${line1Thickness}`}
                    </span>
                    <button
                      type="button"
                      disabled={line1Thickness >= 4}
                      onClick={handleIncreaseLine1Thickness}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                        isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                      }`}
                      title="زيادة سمك السطر الأول"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* سمك العنوان الرئيسي (السطر الثاني والسطر الثالث) */}
                <div className={`flex items-center justify-between px-3 py-2 rounded-xl border shadow-xs ${
                  isDarkMode ? 'bg-[#1c1c20] border-white/10' : 'bg-white border-black/5'
                }`}>
                  <span className="text-xs font-bold text-[#d51717]">سمك السطرين ٢ و ٣:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={headlineThickness <= 0}
                      onClick={handleDecreaseHeadlineThickness}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                        isDarkMode ? 'bg-red-950/40 text-[#ff6b6b] hover:bg-red-900/50' : 'bg-red-50 text-[#d51717] hover:bg-red-100'
                      }`}
                      title="تقليل سمك العنوان"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-12 text-center text-xs font-black text-[#d51717]">
                      {headlineThickness === 0 ? 'عادي' : `+${headlineThickness}`}
                    </span>
                    <button
                      type="button"
                      disabled={headlineThickness >= 4}
                      onClick={handleIncreaseHeadlineThickness}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                        isDarkMode ? 'bg-red-950/40 text-[#ff6b6b] hover:bg-red-900/50' : 'bg-red-50 text-[#d51717] hover:bg-red-100'
                      }`}
                      title="زيادة سمك العنوان"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* أحجام الخطوط */}
              <div className={`border-b pb-3 ${isDarkMode ? 'border-white/10' : 'border-black/5'}`}>
                <div className="mb-2 flex items-center justify-between">
                  <span className={`flex items-center gap-1.5 text-xs font-black ${isDarkMode ? 'text-white' : 'text-black/80'}`}>
                    <Type className="h-3.5 w-3.5 text-[#d51717]" />
                    أحجام الخطوط:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLine1FontSize(60);
                      setHeadlineFontSize(100);
                      recordHistory({ line1FontSize: 60, headlineFontSize: 100 });
                    }}
                    className={`text-[11px] font-bold underline transition ${isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-black/50 hover:text-black'}`}
                  >
                    إعادة ضبط الأحجام
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* حجم السطر الأول */}
                  <div className={`flex items-center justify-between px-3 py-2 rounded-xl border shadow-xs ${
                    isDarkMode ? 'bg-[#1c1c20] border-white/10' : 'bg-white border-black/5'
                  }`}>
                    <span className={`text-xs font-bold ${isDarkMode ? 'text-zinc-300' : 'text-zinc-600'}`}>حجم السطر الأول:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.max(36, line1FontSize - 2);
                          setLine1FontSize(next);
                          recordHistory({ line1FontSize: next });
                        }}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="تصغير خط السطر الأول"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className={`w-12 text-center text-xs font-black ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                        {line1FontSize}px
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.min(85, line1FontSize + 2);
                          setLine1FontSize(next);
                          recordHistory({ line1FontSize: next });
                        }}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="تكبير خط السطر الأول"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* حجم العنوان الرئيسي (السطران 2 و 3) */}
                  <div className={`flex items-center justify-between px-3 py-2 rounded-xl border shadow-xs ${
                    isDarkMode ? 'bg-[#1c1c20] border-white/10' : 'bg-white border-black/5'
                  }`}>
                    <span className={`text-xs font-bold ${isDarkMode ? 'text-zinc-300' : 'text-zinc-600'}`}>حجم السطرين ٢ و ٣:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.max(50, headlineFontSize - 4);
                          setHeadlineFontSize(next);
                          recordHistory({ headlineFontSize: next });
                        }}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="تصغير خط العنوان"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className={`w-12 text-center text-xs font-black ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                        {headlineFontSize}px
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.min(130, headlineFontSize + 4);
                          setHeadlineFontSize(next);
                          recordHistory({ headlineFontSize: next });
                        }}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="تكبير خط العنوان"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* التباعد بين الأسطر (Line Spacing UI) */}
              <div className={`border-b pb-3 ${isDarkMode ? 'border-white/10' : 'border-black/5'}`}>
                <div className="mb-2 flex items-center justify-between">
                  <span className={`flex items-center gap-1.5 text-xs font-black ${isDarkMode ? 'text-white' : 'text-black/80'}`}>
                    <MoveVertical className="h-3.5 w-3.5 text-[#d51717]" />
                    التباعد بين الأسطر (المسافات):
                  </span>
                  {(lineGap1 !== 0 || lineGap2 !== 0) && (
                    <button
                      type="button"
                      onClick={handleResetGaps}
                      className={`text-[11px] font-bold underline transition ${isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-black/50 hover:text-black'}`}
                    >
                      إعادة ضبط المسافات
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* تباعد بين السطر 1 و 2 */}
                  <div className={`flex items-center justify-between px-3 py-2 rounded-xl border shadow-xs ${
                    isDarkMode ? 'bg-[#1c1c20] border-white/10' : 'bg-white border-black/5'
                  }`}>
                    <span className={`text-xs font-bold ${isDarkMode ? 'text-zinc-300' : 'text-zinc-600'}`}>بين السطر ١ و ٢:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={lineGap1 <= -30}
                        onClick={handleDecreaseGap1}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="تقليل المسافة بين السطر الأول والثاني"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className={`w-14 text-center text-xs font-black ${
                        lineGap1 !== 0 ? 'text-[#d51717]' : isDarkMode ? 'text-white' : 'text-zinc-900'
                      }`}>
                        {lineGap1 === 0 ? 'افتراضي' : lineGap1 > 0 ? `+${lineGap1}px` : `${lineGap1}px`}
                      </span>
                      <button
                        type="button"
                        disabled={lineGap1 >= 60}
                        onClick={handleIncreaseGap1}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="زيادة المسافة بين السطر الأول والثاني"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* تباعد بين السطر 2 و 3 */}
                  <div className={`flex items-center justify-between px-3 py-2 rounded-xl border shadow-xs ${
                    isDarkMode ? 'bg-[#1c1c20] border-white/10' : 'bg-white border-black/5'
                  }`}>
                    <span className={`text-xs font-bold ${isDarkMode ? 'text-zinc-300' : 'text-zinc-600'}`}>بين السطر ٢ و ٣:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={lineGap2 <= -30}
                        onClick={handleDecreaseGap2}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="تقليل المسافة بين السطر الثاني والثالث"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className={`w-14 text-center text-xs font-black ${
                        lineGap2 !== 0 ? 'text-[#d51717]' : isDarkMode ? 'text-white' : 'text-zinc-900'
                      }`}>
                        {lineGap2 === 0 ? 'افتراضي' : lineGap2 > 0 ? `+${lineGap2}px` : `${lineGap2}px`}
                      </span>
                      <button
                        type="button"
                        disabled={lineGap2 >= 60}
                        onClick={handleIncreaseGap2}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg disabled:opacity-35 transition ${
                          isDarkMode ? 'bg-[#2b2b32] text-zinc-200 hover:bg-[#34343d]' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="زيادة المسافة بين السطر الثاني والثالث"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* تحريك النصوص بشكل منفصل (تحريك السطر الأول منفصل عن السطرين الآخرين) */}
              <div className={`space-y-2.5 rounded-xl p-3 border text-xs ${
                isDarkMode ? 'bg-[#1c1c20] border-white/10' : 'bg-white border-black/5'
              }`}>
                <div className="flex items-center justify-between pb-1.5 border-b border-inherit">
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Move className="h-3.5 w-3.5 text-[#d51717]" />
                    <span className={isDarkMode ? 'text-white' : 'text-zinc-900'}>
                      تحريك الأسطر (تحكم منفصل لكل سطر):
                    </span>
                  </div>
                  {(line1OffsetX !== 0 || line1OffsetY !== 0 || headlineOffsetX !== 0 || headlineOffsetY !== 0) && (
                    <button
                      type="button"
                      onClick={handleResetAllTextPositions}
                      className={`text-[11px] font-bold underline transition ${
                        isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-black'
                      }`}
                    >
                      إعادة ضبط كافة المواضع
                    </button>
                  )}
                </div>

                {/* صف تحريك السطر الأول (Line 1) المنفصل */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <span className={`font-bold text-xs ${isDarkMode ? 'text-zinc-200' : 'text-zinc-800'}`}>
                      موضع السطر الأول (الأسود):
                    </span>
                    <span className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                      isDarkMode ? 'bg-black/40 text-zinc-300' : 'bg-zinc-100 text-zinc-700'
                    }`}>
                      س: {line1OffsetX > 0 ? `+${line1OffsetX}` : line1OffsetX} ، ص: {line1OffsetY > 0 ? `+${line1OffsetY}` : line1OffsetY}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {/* Directional Nudge buttons for Line 1 */}
                    <button
                      type="button"
                      onClick={() => nudgeLine1(0, -5)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-[#2b2b32] border-white/10 text-zinc-200 hover:bg-[#35353e]' : 'bg-zinc-100 border-black/5 text-zinc-700 hover:bg-zinc-200'
                      }`}
                      title="تحريك السطر الأول للأعلى"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeLine1(0, 5)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-[#2b2b32] border-white/10 text-zinc-200 hover:bg-[#35353e]' : 'bg-zinc-100 border-black/5 text-zinc-700 hover:bg-zinc-200'
                      }`}
                      title="تحريك السطر الأول للأسفل"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeLine1(5, 0)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-[#2b2b32] border-white/10 text-zinc-200 hover:bg-[#35353e]' : 'bg-zinc-100 border-black/5 text-zinc-700 hover:bg-zinc-200'
                      }`}
                      title="تحريك السطر الأول لليمين"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeLine1(-5, 0)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-[#2b2b32] border-white/10 text-zinc-200 hover:bg-[#35353e]' : 'bg-zinc-100 border-black/5 text-zinc-700 hover:bg-zinc-200'
                      }`}
                      title="تحريك السطر الأول لليسار"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>

                    {(line1OffsetX !== 0 || line1OffsetY !== 0) && (
                      <button
                        type="button"
                        onClick={handleResetLine1Position}
                        className={`mr-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                          isDarkMode ? 'bg-[#2b2b32] border-white/10 text-zinc-200 hover:bg-[#35353e]' : 'bg-zinc-100 border-black/5 text-zinc-700 hover:bg-zinc-200'
                        }`}
                        title="إعادة السطر الأول للمنتصف"
                      >
                        إعادة
                      </button>
                    )}
                  </div>
                </div>

                {/* صف تحريك السطرين الثاني والثالث (Headline) المنفصل */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-inherit">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-[#d51717]">
                      موضع العنوان الرئيسي (السطران ٢ و ٣):
                    </span>
                    <span className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                      isDarkMode ? 'bg-black/40 text-red-300' : 'bg-red-50 text-[#d51717]'
                    }`}>
                      س: {headlineOffsetX > 0 ? `+${headlineOffsetX}` : headlineOffsetX} ، ص: {headlineOffsetY > 0 ? `+${headlineOffsetY}` : headlineOffsetY}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {/* Directional Nudge buttons for Headlines */}
                    <button
                      type="button"
                      onClick={() => nudgeHeadline(0, -5)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-red-950/40 border-[#d51717]/40 text-[#ff7373] hover:bg-red-900/50' : 'bg-red-50 border-[#d51717]/30 text-[#d51717] hover:bg-red-100'
                      }`}
                      title="تحريك العنوان للأعلى"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeHeadline(0, 5)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-red-950/40 border-[#d51717]/40 text-[#ff7373] hover:bg-red-900/50' : 'bg-red-50 border-[#d51717]/30 text-[#d51717] hover:bg-red-100'
                      }`}
                      title="تحريك العنوان للأسفل"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeHeadline(5, 0)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-red-950/40 border-[#d51717]/40 text-[#ff7373] hover:bg-red-900/50' : 'bg-red-50 border-[#d51717]/30 text-[#d51717] hover:bg-red-100'
                      }`}
                      title="تحريك العنوان لليمين"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeHeadline(-5, 0)}
                      className={`p-1.5 rounded-lg border transition ${
                        isDarkMode ? 'bg-red-950/40 border-[#d51717]/40 text-[#ff7373] hover:bg-red-900/50' : 'bg-red-50 border-[#d51717]/30 text-[#d51717] hover:bg-red-100'
                      }`}
                      title="تحريك العنوان لليسار"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>

                    {(headlineOffsetX !== 0 || headlineOffsetY !== 0) && (
                      <button
                        type="button"
                        onClick={handleResetHeadlinePosition}
                        className={`mr-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                          isDarkMode ? 'bg-red-950/40 border-[#d51717]/40 text-[#ff7373] hover:bg-red-900/50' : 'bg-red-50 border-[#d51717]/30 text-[#d51717] hover:bg-red-100'
                        }`}
                        title="إعادة العنوان للمنتصف"
                      >
                        إعادة
                      </button>
                    )}
                  </div>
                </div>

                <p className={`text-[11px] pt-1 text-right ${isDarkMode ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  ملاحظة: يمكنك أيضًا سحب أي سطر بالماوس مباشرة داخل المعاينة لتحريكه بانسيابية.
                </p>
              </div>
            </div>

            {/* عنوان قسم الأسطر واختيار الألوان */}
            <div className={`mb-3 flex items-center justify-between pb-2 border-b ${
              isDarkMode ? 'border-white/10' : 'border-black/5'
            }`}>
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Palette className="h-3.5 w-3.5 text-[#d51717]" />
                <span className={isDarkMode ? 'text-white' : 'text-zinc-900'}>
                  نصوص الخبر وأداة اختيار الألوان (Color Picker لكل سطر):
                </span>
              </div>
              {(line1Color.toLowerCase() !== DEFAULT_LINE1_COLOR.toLowerCase() ||
                line2Color.toLowerCase() !== DEFAULT_LINE2_COLOR.toLowerCase() ||
                line3Color.toLowerCase() !== DEFAULT_LINE3_COLOR.toLowerCase()) && (
                <button
                  type="button"
                  onClick={handleResetLineColors}
                  className={`text-[11px] font-bold underline transition ${
                    isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-black'
                  }`}
                  title="استعادة ألوان كافة الأسطر للافتراضي"
                >
                  استعادة الألوان الافتراضية
                </button>
              )}
            </div>

            {/* Line 1 */}
            <div className="mb-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label htmlFor="first-line" className={`flex items-center gap-1.5 text-xs font-bold ${
                  isDarkMode ? 'text-zinc-200' : 'text-zinc-800'
                }`}>
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/20 shadow-xs shrink-0"
                    style={{ backgroundColor: line1Color }}
                  />
                  <span>السطر الأول (سياق/مصدر)</span>
                  <span className={`text-[11px] font-normal ${isDarkMode ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    ({line1FontSize}px — سمك: {line1Thickness === 0 ? 'عادي' : `+${line1Thickness}`})
                  </span>
                </label>

                {/* أدوات اختيار اللون للسطر الأول */}
                <div className="flex items-center gap-1.5">
                  {/* باليت ألوان سريعة */}
                  <div className="flex items-center gap-1">
                    {LINE_COLOR_PRESETS.map(preset => (
                      <button
                        key={preset.color}
                        type="button"
                        onClick={() => {
                          setLine1Color(preset.color);
                          recordHistory({ line1Color: preset.color });
                        }}
                        title={`تلوين السطر الأول: ${preset.name}`}
                        className={`h-5 w-5 rounded-full border transition-transform hover:scale-115 ${
                          line1Color.toLowerCase() === preset.color.toLowerCase()
                            ? 'ring-2 ring-[#d51717] ring-offset-1 scale-110 border-white'
                            : 'border-black/20 opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.color }}
                      />
                    ))}
                  </div>

                  {/* أداة اختيار اللون المخصص Color Picker */}
                  <label
                    className={`relative flex items-center gap-1 cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold transition shadow-2xs ${
                      isDarkMode
                        ? 'bg-[#25252b] border-white/10 hover:border-white/25 text-zinc-200'
                        : 'bg-white border-black/10 hover:border-black/25 text-zinc-700'
                    }`}
                    title="اختيار لون مخصص للسطر الأول (Color Picker)"
                  >
                    <Palette className="h-3 w-3 text-[#d51717]" />
                    <span className="font-mono text-[10px] uppercase font-bold">{line1Color}</span>
                    <input
                      type="color"
                      value={line1Color}
                      onChange={e => {
                        setLine1Color(e.target.value);
                      }}
                      onBlur={e => {
                        recordHistory({ line1Color: e.target.value });
                      }}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>

                  {line1Color.toLowerCase() !== DEFAULT_LINE1_COLOR.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => {
                        setLine1Color(DEFAULT_LINE1_COLOR);
                        recordHistory({ line1Color: DEFAULT_LINE1_COLOR });
                      }}
                      className={`text-[11px] font-bold underline transition ${
                        isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-black'
                      }`}
                      title="استعادة اللون الافتراضي (أسود)"
                    >
                      استعادة
                    </button>
                  )}
                </div>
              </div>
            </div>
            <textarea
              id="first-line"
              rows={1}
              value={line1}
              onChange={e => {
                setLine1(e.target.value.replace(/\r?\n/g, ' '));
              }}
              onBlur={() => recordHistory()}
              className={`mb-4 w-full rounded-2xl border p-4 text-base outline-none focus:border-[#d51717] focus:ring-2 focus:ring-[#d51717]/15 transition font-arabic ${
                isDarkMode 
                  ? 'border-white/10 bg-[#25252b] text-white' 
                  : 'border-black/10 bg-[#fafafa] text-black'
              }`}
              style={{ borderRightColor: line1Color, borderRightWidth: '4px' }}
            />

            {/* Line 2 */}
            <div className="mb-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label htmlFor="second-line" className="flex items-center gap-1.5 text-xs font-bold text-[#d51717]">
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/20 shadow-xs shrink-0"
                    style={{ backgroundColor: line2Color }}
                  />
                  <span>السطر الثاني (عنوان رئيسي)</span>
                  <span className="text-[11px] text-red-400 font-normal">
                    ({headlineFontSize}px Bold — سمك: {headlineThickness === 0 ? 'عادي' : `+${headlineThickness}`})
                  </span>
                </label>

                {/* أدوات اختيار اللون للسطر الثاني */}
                <div className="flex items-center gap-1.5">
                  {/* باليت ألوان سريعة */}
                  <div className="flex items-center gap-1">
                    {LINE_COLOR_PRESETS.map(preset => (
                      <button
                        key={preset.color}
                        type="button"
                        onClick={() => {
                          setLine2Color(preset.color);
                          recordHistory({ line2Color: preset.color });
                        }}
                        title={`تلوين السطر الثاني: ${preset.name}`}
                        className={`h-5 w-5 rounded-full border transition-transform hover:scale-115 ${
                          line2Color.toLowerCase() === preset.color.toLowerCase()
                            ? 'ring-2 ring-[#d51717] ring-offset-1 scale-110 border-white'
                            : 'border-black/20 opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.color }}
                      />
                    ))}
                  </div>

                  {/* أداة اختيار اللون المخصص Color Picker */}
                  <label
                    className={`relative flex items-center gap-1 cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold transition shadow-2xs ${
                      isDarkMode
                        ? 'bg-[#25252b] border-white/10 hover:border-white/25 text-zinc-200'
                        : 'bg-white border-black/10 hover:border-black/25 text-zinc-700'
                    }`}
                    title="اختيار لون مخصص للسطر الثاني (Color Picker)"
                  >
                    <Palette className="h-3 w-3 text-[#d51717]" />
                    <span className="font-mono text-[10px] uppercase font-bold">{line2Color}</span>
                    <input
                      type="color"
                      value={line2Color}
                      onChange={e => {
                        setLine2Color(e.target.value);
                      }}
                      onBlur={e => {
                        recordHistory({ line2Color: e.target.value });
                      }}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>

                  {line2Color.toLowerCase() !== DEFAULT_LINE2_COLOR.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => {
                        setLine2Color(DEFAULT_LINE2_COLOR);
                        recordHistory({ line2Color: DEFAULT_LINE2_COLOR });
                      }}
                      className={`text-[11px] font-bold underline transition ${
                        isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-black'
                      }`}
                      title="استعادة اللون الافتراضي (أحمر)"
                    >
                      استعادة
                    </button>
                  )}
                </div>
              </div>
            </div>
            <textarea
              id="second-line"
              rows={1}
              value={line2}
              onChange={e => {
                setLine2(e.target.value.replace(/\r?\n/g, ' '));
              }}
              onBlur={() => recordHistory()}
              className={`mb-4 w-full rounded-2xl border p-4 text-base font-bold outline-none focus:border-[#d51717] focus:ring-2 focus:ring-[#d51717]/15 transition font-arabic ${
                isDarkMode 
                  ? 'border-white/10 bg-[#25252b] text-white' 
                  : 'border-black/10 bg-[#fafafa] text-zinc-900'
              }`}
              style={{ borderRightColor: line2Color, borderRightWidth: '4px' }}
            />

            {/* Line 3 */}
            <div className="mb-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label htmlFor="third-line" className={`flex items-center gap-1.5 text-xs font-bold ${
                  isDarkMode ? 'text-white' : 'text-zinc-900'
                }`}>
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/20 shadow-xs shrink-0"
                    style={{ backgroundColor: line3Color }}
                  />
                  <span>السطر الثالث (استكمال العنوان)</span>
                  <span className={`text-[11px] font-normal ${isDarkMode ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    ({headlineFontSize}px Bold — سمك: {headlineThickness === 0 ? 'عادي' : `+${headlineThickness}`})
                  </span>
                </label>

                {/* أدوات اختيار اللون للسطر الثالث */}
                <div className="flex items-center gap-1.5">
                  {/* باليت ألوان سريعة */}
                  <div className="flex items-center gap-1">
                    {LINE_COLOR_PRESETS.map(preset => (
                      <button
                        key={preset.color}
                        type="button"
                        onClick={() => {
                          setLine3Color(preset.color);
                          recordHistory({ line3Color: preset.color });
                        }}
                        title={`تلوين السطر الثالث: ${preset.name}`}
                        className={`h-5 w-5 rounded-full border transition-transform hover:scale-115 ${
                          line3Color.toLowerCase() === preset.color.toLowerCase()
                            ? 'ring-2 ring-[#d51717] ring-offset-1 scale-110 border-white'
                            : 'border-black/20 opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.color }}
                      />
                    ))}
                  </div>

                  {/* أداة اختيار اللون المخصص Color Picker */}
                  <label
                    className={`relative flex items-center gap-1 cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold transition shadow-2xs ${
                      isDarkMode
                        ? 'bg-[#25252b] border-white/10 hover:border-white/25 text-zinc-200'
                        : 'bg-white border-black/10 hover:border-black/25 text-zinc-700'
                    }`}
                    title="اختيار لون مخصص للسطر الثالث (Color Picker)"
                  >
                    <Palette className="h-3 w-3 text-[#d51717]" />
                    <span className="font-mono text-[10px] uppercase font-bold">{line3Color}</span>
                    <input
                      type="color"
                      value={line3Color}
                      onChange={e => {
                        setLine3Color(e.target.value);
                      }}
                      onBlur={e => {
                        recordHistory({ line3Color: e.target.value });
                      }}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>

                  {line3Color.toLowerCase() !== DEFAULT_LINE3_COLOR.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => {
                        setLine3Color(DEFAULT_LINE3_COLOR);
                        recordHistory({ line3Color: DEFAULT_LINE3_COLOR });
                      }}
                      className={`text-[11px] font-bold underline transition ${
                        isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-black'
                      }`}
                      title="استعادة اللون الافتراضي (أسود)"
                    >
                      استعادة
                    </button>
                  )}
                </div>
              </div>
            </div>
            <textarea
              id="third-line"
              rows={1}
              value={line3}
              onChange={e => {
                setLine3(e.target.value.replace(/\r?\n/g, ' '));
              }}
              onBlur={() => recordHistory()}
              className={`w-full rounded-2xl border p-4 text-base font-bold outline-none focus:border-[#d51717] focus:ring-2 focus:ring-[#d51717]/15 transition font-arabic ${
                isDarkMode 
                  ? 'border-white/10 bg-[#25252b] text-white' 
                  : 'border-black/10 bg-[#fafafa] text-zinc-900'
              }`}
              style={{ borderRightColor: line3Color, borderRightWidth: '4px' }}
            />
          </div>
        </aside>

        {/* Live Preview Column */}
        <div className="order-1 lg:order-2">
          <div className="sticky top-6 rounded-[30px] bg-[#202020] p-4 shadow-[0_25px_70px_rgba(0,0,0,.18)] sm:p-6 text-white">
            {/* Preview Header */}
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-black text-base">معاينة التصميم</p>
                <p className="mt-0.5 text-xs text-white/45">
                  1200 × 1600 بكسل {
                    layoutMode === 'blend-v'
                      ? '— صورتان فوق بعض (دمج انسيابي تدريجي)'
                      : layoutMode === 'split-v'
                      ? '— صورتان فوق بعض (فاصل أبيض)'
                      : layoutMode === 'split-h'
                      ? '— صورتان جنباً إلى جنب (يمين ويسار)'
                      : '— نمط صورة واحدة'
                  }
                </p>
              </div>
              <span className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white/80">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                مباشر
              </span>
            </div>

            {/* Canvas Container */}
            <div className="mx-auto aspect-[3/4] max-h-[calc(100vh-220px)] overflow-hidden rounded-xl bg-white shadow-2xl relative">
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                aria-label="معاينة بطاقة الخبر — اسحب لتحريك الصورة أو النص"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={() => {
                  if (!pointerStartRef.current) {
                    setHoveredTextTarget(null);
                  }
                }}
                className={`h-full w-full touch-none select-none ${
                  isDraggingText || isDraggingImage
                    ? 'cursor-grabbing'
                    : isHoveringText
                    ? 'cursor-move'
                    : 'cursor-grab'
                }`}
              />

              {/* Floating hint when hovering or dragging text */}
              {(isHoveringText || isDraggingText) && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/85 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-lg backdrop-blur-xs border border-white/15">
                  <Move className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    {isDraggingText === 'line1'
                      ? 'تحريك السطر الأول (الأسود) فقط…'
                      : isDraggingText === 'headline'
                      ? 'تحريك السطرين ٢ و ٣ (العنوان الرئيسي)…'
                      : 'اسحب السطر الأول أو العنوان لتحريكه بشكل منفصل'}
                  </span>
                </div>
              )}
            </div>

            {/* Download & Controls Bar */}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs sm:text-sm text-white/60 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                {statusMessage}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="صيغة التنزيل"
                  value={downloadFormat}
                  onChange={e => setDownloadFormat(e.target.value as 'png' | 'jpg')}
                  className="h-12 rounded-xl bg-white/10 text-white px-3 text-sm outline-none border border-white/10 focus:border-white/30"
                >
                  <option value="png" className="text-black">PNG — جودة عالية</option>
                  <option value="jpg" className="text-black">JPG — حجم أصغر</option>
                </select>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex h-12 items-center gap-2 rounded-xl bg-white px-5 text-sm font-black text-black hover:bg-white/85 shadow-lg transition active:scale-95"
                >
                  <Download className="h-4 w-4" />
                  تنزيل
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className={`mx-auto flex max-w-[1500px] items-center justify-center gap-2 px-5 pb-8 text-center text-sm ${
        isDarkMode ? 'text-zinc-500' : 'text-black/45'
      }`}>
        <ImagePlus className="h-4 w-4" />
        الهوية البصرية مستخرجة من ملف التصميم المفتوح
      </footer>
    </main>
  );
}
