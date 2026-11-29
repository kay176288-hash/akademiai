import { useCampusStore } from '../store/useCampusStore';
import type {
  AISettings,
  MindmapNode,
  MindmapNodeColor,
  StudioFlashcard,
  StudioMaterialRef,
} from '../types';
import { getLanguageSpec } from '../utils/i18n';
import { invokeTextTask, parseSelfHealingJson } from './aiEngine';

const BRANCH_COLORS: MindmapNodeColor[] = ['cobalt', 'amber', 'violet', 'emerald', 'slate'];

function activeLanguageDirective(): string {
  const lang = useCampusStore.getState().language;
  if (!lang || lang === 'en') return '';
  const spec = getLanguageSpec(lang);
  return ` Write all user-facing labels, notes, questions, answers, and feedback in ${spec.englishName} (${spec.nativeName}).`;
}

function buildMaterialsContext(topic: string, materials: StudioMaterialRef[]): string {
  const parts: string[] = [`Study Workspace Title: ${topic}`];
  if (materials.length > 0) {
    parts.push(
      'Attached Study Materials (PRIMARY SOURCE OF TRUTH — base your response directly on these):\n' +
        materials
          .map((m, i) => `[Source ${i + 1}: ${m.title}]\n${m.excerpt.slice(0, 5200)}`)
          .join('\n\n')
    );
  }
  return parts.join('\n\n');
}

/**
 * Computes clean horizontal radial-tree coordinates (like MindMeister / Heptabase) for any tree of MindmapNodes.
 */
export function layoutMindmapTree(
  rawNodes: Array<{
    id: string;
    parentId: string | null;
    label: string;
    notes?: string;
    color?: MindmapNodeColor;
  }>
): MindmapNode[] {
  if (rawNodes.length === 0) return [];
  const childrenMap = new Map<string | null, typeof rawNodes>();
  rawNodes.forEach((n) => {
    const key = n.parentId ?? null;
    const list = childrenMap.get(key) ?? [];
    list.push(n);
    childrenMap.set(key, list);
  });

  const roots = childrenMap.get(null) ?? [rawNodes[0]];
  const root = roots[0];
  const positioned: MindmapNode[] = [];
  const visited = new Set<string>();

  // Compute leaf heights so branches never overlap vertically
  const subtreeHeight = new Map<string, number>();
  const calcHeight = (id: string, depth: number): number => {
    if (depth > 6) return 1;
    const kids = (childrenMap.get(id) ?? []).filter((k) => k.id !== id);
    if (kids.length === 0) {
      subtreeHeight.set(id, 1);
      return 1;
    }
    const sum = kids.reduce((acc, k) => acc + calcHeight(k.id, depth + 1), 0);
    const h = Math.max(1, sum);
    subtreeHeight.set(id, h);
    return h;
  };
  calcHeight(root.id, 0);

  const ROW_GAP = 104;
  const COL_GAP = 286;
  const ROOT_X = 90;
  const totalUnits = subtreeHeight.get(root.id) ?? 1;
  const totalPixelH = Math.max(460, totalUnits * ROW_GAP);

  const place = (
    node: (typeof rawNodes)[number],
    depth: number,
    topY: number,
    spanH: number,
    inheritedColor: MindmapNodeColor
  ) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const cy = topY + spanH / 2;
    const x = ROOT_X + depth * COL_GAP;
    const color: MindmapNodeColor =
      depth === 0 ? 'brand' : node.color && node.color !== 'brand' ? node.color : inheritedColor;

    positioned.push({
      id: node.id,
      parentId: depth === 0 ? null : node.parentId,
      label: node.label,
      notes: node.notes || '',
      x: Math.round(x),
      y: Math.round(cy),
      color,
    });

    const kids = (childrenMap.get(node.id) ?? []).filter((k) => !visited.has(k.id));
    if (kids.length === 0) return;

    const totalChildUnits = kids.reduce((acc, k) => acc + (subtreeHeight.get(k.id) ?? 1), 0);
    let cursorY = topY;
    kids.forEach((kid, idx) => {
      const units = subtreeHeight.get(kid.id) ?? 1;
      const kidSpan = (units / Math.max(1, totalChildUnits)) * spanH;
      const branchColor =
        depth === 0 ? BRANCH_COLORS[idx % BRANCH_COLORS.length] : color;
      place(kid, depth + 1, cursorY, kidSpan, branchColor);
      cursorY += kidSpan;
    });
  };

  place(root, 0, 50, totalPixelH, 'brand');

  // Place any disconnected orphans neatly below
  let orphanY = totalPixelH + 110;
  rawNodes.forEach((n, idx) => {
    if (!visited.has(n.id)) {
      positioned.push({
        id: n.id,
        parentId: root.id,
        label: n.label,
        notes: n.notes || '',
        x: ROOT_X + COL_GAP,
        y: orphanY,
        color: BRANCH_COLORS[idx % BRANCH_COLORS.length],
      });
      orphanY += 72;
    }
  });

  return positioned;
}

/**
 * Generates a structured multi-branch visual Mindmap from topic + attached study materials.
 */
export async function generateStudioMindmap(params: {
  topic: string;
  materials: StudioMaterialRef[];
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<MindmapNode[]> {
  const ctx = buildMaterialsContext(params.topic, params.materials);
  const res = await invokeTextTask({
    profile: 'reasoning',
    jsonMode: true,
    settings: params.settings,
    onCircuitTrip: params.onCircuitTrip,
    systemInstruction:
      'You are an expert educational visual designer creating crisp, accurate academic mindmaps. Return ONLY valid JSON.' +
      activeLanguageDirective(),
    prompt: `${ctx}

Build a comprehensive, structured study mindmap with:
- 1 root node (parentId: null)
- 3 to 5 major branch nodes connected to the root
- 3 to 4 crisp, high-signal child leaf nodes under each major branch (concise 2-7 word labels + helpful 1-sentence study note).

Return ONLY valid JSON:
{
  "nodes": [
    { "id": "root", "parentId": null, "label": "Central Topic", "notes": "High-level summary" },
    { "id": "b1", "parentId": "root", "label": "Major Concept 1", "notes": "..." },
    { "id": "b1_1", "parentId": "b1", "label": "Key detail or formula", "notes": "..." }
  ]
}`,
  });

  const parsed = parseSelfHealingJson<{
    nodes?: Array<{ id: string; parentId: string | null; label: string; notes?: string }>;
  }>(res.data);

  const list = Array.isArray(parsed.nodes) ? parsed.nodes : [];
  if (list.length === 0) {
    throw new Error('Could not generate mindmap nodes. Try providing a slightly more specific topic.');
  }
  return layoutMindmapTree(list);
}

/**
 * Expands a single selected mindmap node by generating 3-4 focused sub-nodes.
 */
export async function expandStudioMindmapNode(params: {
  topic: string;
  targetNode: MindmapNode;
  existingLabels: string[];
  materials: StudioMaterialRef[];
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<Array<{ label: string; notes: string }>> {
  const ctx = buildMaterialsContext(params.topic, params.materials);
  const res = await invokeTextTask({
    profile: 'fast',
    jsonMode: true,
    settings: params.settings,
    onCircuitTrip: params.onCircuitTrip,
    systemInstruction:
      'You expand academic mindmap concepts into concise, non-redundant sub-nodes. Return ONLY valid JSON.',
    prompt: `${ctx}

Selected Node to Expand: "${params.targetNode.label}"${
      params.targetNode.notes ? ` (${params.targetNode.notes})` : ''
    }
Existing nodes already in map (avoid repeating): ${params.existingLabels.slice(0, 25).join(', ')}

Generate 3 to 4 crisp child sub-nodes that deepen understanding of "${params.targetNode.label}".
Return ONLY valid JSON:
{
  "children": [
    { "label": "Concise 2-6 word sub-concept", "notes": "Clear 1-sentence explanation" }
  ]
}`,
  });

  const parsed = parseSelfHealingJson<{
    children?: Array<{ label: string; notes?: string }>;
  }>(res.data);

  return (parsed.children || [])
    .filter((c) => c?.label?.trim())
    .map((c) => ({ label: c.label.trim(), notes: (c.notes || '').trim() }));
}

/**
 * Generates an Active Recall Flashcard deck grounded in materials and/or mindmap concepts.
 */
export async function generateStudioFlashcards(params: {
  topic: string;
  materials: StudioMaterialRef[];
  mindmapNodes?: MindmapNode[];
  count?: number;
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<StudioFlashcard[]> {
  const count = params.count ?? 8;
  const ctx = buildMaterialsContext(params.topic, params.materials);
  const nodeHints =
    params.mindmapNodes && params.mindmapNodes.length > 0
      ? `\nExisting Mindmap Concepts:\n${params.mindmapNodes
          .slice(0, 20)
          .map((n) => `- [${n.id}] ${n.label}`)
          .join('\n')}`
      : '';

  const res = await invokeTextTask({
    profile: 'reasoning',
    jsonMode: true,
    settings: params.settings,
    onCircuitTrip: params.onCircuitTrip,
    systemInstruction:
      'You create rigorous college-level active-recall flashcards with crisp questions and clear structured answers. Return ONLY valid JSON.' +
      activeLanguageDirective(),
    prompt: `${ctx}${nodeHints}

Generate ${count} high-signal active recall flashcards testing deep conceptual understanding (not trivial definitions).
Return ONLY valid JSON:
{
  "cards": [
    {
      "front": "Clear, specific question?",
      "back": "Structured Markdown answer with bullet points or formula if helpful.",
      "topic": "Short subtopic label",
      "sourceLabel": "Name of attached source or Studio topic",
      "linkedNodeId": "optional matching mindmap node id or null"
    }
  ]
}`,
  });

  const parsed = parseSelfHealingJson<{
    cards?: Array<{
      front: string;
      back: string;
      topic?: string;
      sourceLabel?: string;
      linkedNodeId?: string | null;
    }>;
  }>(res.data);

  const cards = (parsed.cards || []).filter((c) => c?.front?.trim() && c?.back?.trim());
  if (cards.length === 0) {
    throw new Error('Could not generate flashcards right now. Please try again.');
  }

  return cards.map((c, i) => ({
    id: `fc_${Date.now().toString(36)}_${i}`,
    front: c.front.trim(),
    back: c.back.trim(),
    topic: (c.topic || params.topic).trim(),
    sourceLabel: (c.sourceLabel || params.materials[0]?.title || params.topic).trim(),
    linkedNodeId: c.linkedNodeId || null,
    mastery: 'new',
  }));
}

/**
 * Conceptually grades a student's typed flashcard answer (Mode 2 from Studio design).
 */
export async function gradeFlashcardAnswer(params: {
  question: string;
  referenceAnswer: string;
  studentAnswer: string;
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<{
  verdict: 'correct' | 'partial' | 'incorrect';
  matchPercent: number;
  feedback: string;
}> {
  const res = await invokeTextTask({
    profile: 'fast',
    jsonMode: true,
    settings: params.settings,
    onCircuitTrip: params.onCircuitTrip,
    systemInstruction:
      'You are an encouraging, precise academic tutor grading a student flashcard response by conceptual accuracy (not exact wording). Return ONLY valid JSON.',
    prompt: `Question: ${params.question}
Reference Answer: ${params.referenceAnswer}
Student's Typed Answer: ${params.studentAnswer}

Evaluate conceptual accuracy and return ONLY valid JSON:
{
  "verdict": "correct" | "partial" | "incorrect",
  "matchPercent": 0-100,
  "feedback": "1-2 crisp sentences explaining what they nailed or missed."
}`,
  });

  const parsed = parseSelfHealingJson<{
    verdict?: string;
    matchPercent?: number;
    feedback?: string;
  }>(res.data);

  const verdict =
    parsed.verdict === 'correct' || parsed.verdict === 'partial' || parsed.verdict === 'incorrect'
      ? parsed.verdict
      : (parsed.matchPercent ?? 0) >= 75
        ? 'correct'
        : (parsed.matchPercent ?? 0) >= 40
          ? 'partial'
          : 'incorrect';

  return {
    verdict,
    matchPercent: Math.max(0, Math.min(100, Math.round(Number(parsed.matchPercent) || 0))),
    feedback:
      parsed.feedback?.trim() ||
      (verdict === 'correct'
        ? 'Your answer captures the core concept accurately!'
        : 'Compare your answer with the key details on the back of the card.'),
  };
}

/**
 * Generates a gentle conceptual hint for a flashcard without giving away the exact answer.
 */
export async function getFlashcardHint(params: {
  question: string;
  referenceAnswer: string;
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<string> {
  const res = await invokeTextTask({
    profile: 'fast',
    settings: params.settings,
    onCircuitTrip: params.onCircuitTrip,
    systemInstruction:
      'Give a 1-2 sentence conceptual nudge/hint for a student flashcard WITHOUT directly spoiling the final answer.',
    prompt: `Question: ${params.question}\nAnswer (do NOT reveal directly): ${params.referenceAnswer}\n\nProvide a short helpful hint:`,
  });
  return res.data.trim();
}

/**
 * Generates one similar/follow-up flashcard to deepen mastery of the current card.
 */
export async function generateSimilarFlashcard(params: {
  card: StudioFlashcard;
  topic: string;
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<StudioFlashcard> {
  const res = await invokeTextTask({
    profile: 'fast',
    jsonMode: true,
    settings: params.settings,
    onCircuitTrip: params.onCircuitTrip,
    systemInstruction:
      'Create ONE new complementary active-recall flashcard testing a related angle of the concept. Return ONLY valid JSON.',
    prompt: `Topic: ${params.topic}
Existing Card Front: ${params.card.front}
Existing Card Back: ${params.card.back}

Return ONLY valid JSON:
{ "front": "New related question?", "back": "Clear concise answer", "topic": "${params.card.topic}" }`,
  });

  const parsed = parseSelfHealingJson<{ front?: string; back?: string; topic?: string }>(res.data);
  if (!parsed.front || !parsed.back) {
    throw new Error('Could not generate a similar card right now.');
  }
  return {
    id: `fc_${Date.now().toString(36)}_sim`,
    front: parsed.front.trim(),
    back: parsed.back.trim(),
    topic: (parsed.topic || params.card.topic).trim(),
    sourceLabel: params.card.sourceLabel || params.topic,
    linkedNodeId: params.card.linkedNodeId ?? null,
    mastery: 'new',
  };
}

export interface GeneratedWhiteboardCard {
  title: string;
  bullets: string;
  color: 'slate' | 'sky' | 'mint' | 'yellow' | 'violet' | 'rose';
}

const VALID_WB_COLORS = new Set<GeneratedWhiteboardCard['color']>([
  'slate',
  'sky',
  'mint',
  'yellow',
  'violet',
  'rose',
]);

function normalizeCardBullets(raw: unknown): string {
  if (Array.isArray(raw)) {
    return raw
      .map((line) => String(line ?? '').trim())
      .filter(Boolean)
      .map((line) => (line.startsWith('-') || line.startsWith('*') || /^\d+\./.test(line) ? line : `- ${line}`))
      .join('\n');
  }
  if (typeof raw === 'string') {
    return raw
      .replace(/\\n/g, '\n')
      .replace(/\r\n/g, '\n')
      .trim();
  }
  return '';
}

function extractCardsFromParsed(
  parsed: unknown
): Array<{ title?: unknown; heading?: unknown; bullets?: unknown; content?: unknown; points?: unknown; color?: unknown }> {
  if (!parsed || typeof parsed !== 'object') return [];
  if (Array.isArray(parsed)) return parsed;
  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.cards)) return obj.cards;
  if (Array.isArray(obj.items)) return obj.items;
  if (Array.isArray(obj.sections)) return obj.sections;
  if (obj.title || obj.bullets || obj.content || obj.points) return [obj];
  return [];
}

/**
 * Explains a student's specific request or attached materials visually as 1-4 clean,
 * structured Markdown cards arranged neatly on the Whiteboard Canvas (NEVER raw JSON).
 */
export async function generateWhiteboardExplanationCards(params: {
  prompt?: string;
  topic: string;
  materials: StudioMaterialRef[];
  existingCardTitles?: string[];
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<GeneratedWhiteboardCard[]> {
  const ctx = buildMaterialsContext(params.topic, params.materials);
  const hasCustomPrompt = Boolean(params.prompt && params.prompt.trim().length > 0);
  const hasRealMaterials = params.materials.some(
    (m) => m.excerpt && m.excerpt.trim().length > 40 && !m.excerpt.trim().startsWith('[Attached ')
  );

  const studentGoal = hasCustomPrompt
    ? `EXACT STUDENT REQUEST (FOLLOW THIS DIRECTLY): ${params.prompt!.trim()}`
    : hasRealMaterials
      ? `TASK: Summarize the ACTUAL concepts, key definitions, steps, and formulas found inside the Attached Study Materials above into clean visual study cards.`
      : `TASK: Create clean visual study cards explaining the core concepts, steps, and key formulas for "${params.topic}".`;

  const existingHint =
    params.existingCardTitles && params.existingCardTitles.length > 0
      ? `\nCards already on the whiteboard (do not duplicate unless asked): ${params.existingCardTitles.slice(0, 12).join(', ')}`
      : '';

  const res = await invokeTextTask({
    profile: 'reasoning',
    jsonMode: true,
    settings: params.settings,
    onCircuitTrip: params.onCircuitTrip,
    systemInstruction:
      'You are an expert study designer who creates ultra-clear, directly relevant visual Whiteboard cards. Follow the student request and attached study materials strictly—NEVER invent unrelated topics, NEVER drift off-topic, and NEVER put JSON syntax inside card text. Return ONLY a single valid JSON object matching the schema.' +
      activeLanguageDirective(),
    prompt: `${ctx}${existingHint}

${studentGoal}

Rules:
1. Stay 100% relevant to the student's request and attached materials. If the student asked for something specific (like a formula, comparison, timeline, or specific question), answer ONLY that cleanly.
2. Produce 1 focused card for a narrow question, or 2 to 4 well-organized visual cards for a broader topic or attached document summary.
3. Each card must have:
   - "title": Crisp 2-6 word heading (NEVER repeat the user's prompt verbatim as a truncated sentence)
   - "bullets": 3 to 5 concise Markdown bullet points (each starting with "- ", using **bold** key terms and clean formulas where helpful). Plain readable Markdown ONLY — NO JSON, NO code braces.
   - "color": one of "slate", "sky", "mint", "yellow", "violet", "rose"

Return ONLY valid JSON:
{
  "cards": [
    {
      "title": "Concise Concept Title",
      "bullets": "- **Key idea:** clear explanation\\n- **Mechanism / Formula:** exact step\\n- **Takeaway:** what to remember",
      "color": "sky"
    }
  ]
}`,
  });

  const paletteCycle: GeneratedWhiteboardCard['color'][] = ['sky', 'mint', 'violet', 'yellow'];

  // 1) Try robust JSON extraction (handles { cards: [...] }, [...], or { title, bullets })
  try {
    const parsed = parseSelfHealingJson<unknown>(res.data);
    const rawList = extractCardsFromParsed(parsed);
    const cleanCards: GeneratedWhiteboardCard[] = [];

    rawList.forEach((entry, idx) => {
      const title = String(entry.title ?? entry.heading ?? '').trim();
      const bullets = normalizeCardBullets(entry.bullets ?? entry.content ?? entry.points);
      const rawColor = String(entry.color ?? '').toLowerCase() as GeneratedWhiteboardCard['color'];
      const color = VALID_WB_COLORS.has(rawColor) ? rawColor : paletteCycle[idx % paletteCycle.length];

      if (bullets) {
        cleanCards.push({
          title: title || (rawList.length === 1 ? params.topic : `Key Concept ${idx + 1}`),
          bullets,
          color,
        });
      }
    });

    if (cleanCards.length > 0) {
      return cleanCards.slice(0, 4);
    }
  } catch {
    // Fall through to clean Markdown fallback below
  }

  // 2) Clean non-JSON Markdown fallback (never dump raw JSON syntax!)
  const stripped = res.data
    .replace(/^```(?:json|markdown|md)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  // If the output still looks like broken JSON, extract any "title"/"bullets" pairs via regex
  const regexCards: GeneratedWhiteboardCard[] = [];
  const pairRe = /"title"\s*:\s*"([^"]+)"[\s\S]*?"bullets"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let match: RegExpExecArray | null = pairRe.exec(stripped);
  while (match) {
    const title = match[1].trim();
    const bullets = match[2].replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
    if (title && bullets) {
      regexCards.push({
        title,
        bullets,
        color: paletteCycle[regexCards.length % paletteCycle.length],
      });
    }
    match = pairRe.exec(stripped);
  }
  if (regexCards.length > 0) {
    return regexCards.slice(0, 4);
  }

  const firstHeading = stripped.match(/^#+\s+(.+)$/m)?.[1]?.trim();
  const cleanBody = stripped.replace(/^#+\s+.+\n?/, '').trim() || stripped;
  return [
    {
      title: firstHeading || params.topic || 'Study Summary',
      bullets: cleanBody,
      color: 'slate',
    },
  ];
}

/** Backwards-compatible wrapper */
export async function generateWhiteboardExplanationCard(params: {
  prompt: string;
  topic: string;
  materials: StudioMaterialRef[];
  settings: AISettings;
  onCircuitTrip?: (until: number) => void;
}): Promise<{ title: string; bullets: string }> {
  const cards = await generateWhiteboardExplanationCards(params);
  return { title: cards[0].title, bullets: cards[0].bullets };
}
