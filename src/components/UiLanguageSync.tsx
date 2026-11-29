import { useEffect, useRef } from 'react';
import {
  getCachedUiTranslation,
  shouldTranslateUiText,
  translateUiPhrasesBatch,
} from '../services/uiTranslationEngine';
import { useCampusStore } from '../store/useCampusStore';
import type { LanguageCode } from '../types';

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'PATH',
  'CODE',
  'PRE',
  'TEXTAREA',
  'INPUT',
  'KBD',
]);

const TRANSLATABLE_ATTRS = ['placeholder', 'title'] as const;

// Track original English strings per live DOM node so switching languages or returning to English is 100% lossless
const origTextMap = new WeakMap<Text, string>();
const appliedTextMap = new WeakMap<Text, string>();
const origAttrMap = new WeakMap<Element, Partial<Record<(typeof TRANSLATABLE_ATTRS)[number], string>>>();
const appliedAttrMap = new WeakMap<
  Element,
  Partial<Record<(typeof TRANSLATABLE_ATTRS)[number], string>>
>();

function isSkippedElement(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.getAttribute('data-no-translate') === 'true') return true;
    if (cur.getAttribute('contenteditable') === 'true') return true;
    cur = cur.parentElement;
  }
  return false;
}

function isAttrSkippedElement(el: Element): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (cur.getAttribute('data-no-translate') === 'true') return true;
    cur = cur.parentElement;
  }
  return false;
}

/**
 * Mounts once at the root of the authenticated workspace and guarantees that EVERY
 * visible UI string, subtitle, filter pill, empty state, placeholder, and tooltip
 * translates seamlessly into the selected language (all 25 supported languages),
 * while preserving user-authored content marked with `data-no-translate="true"`.
 */
export function UiLanguageSync() {
  const language = useCampusStore((s) => s.language);
  const langRef = useRef<LanguageCode>(language);
  langRef.current = language;

  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;

    let cancelled = false;
    let scanTimer: number | null = null;
    let mutatingInternally = false;

    const scanAndApply = () => {
      if (cancelled) return;
      const activeLang = langRef.current;

      const missingPhrases: string[] = [];
      const pendingTextNodes: Array<{ node: Text; orig: string }> = [];
      const pendingAttrs: Array<{
        el: Element;
        attr: (typeof TRANSLATABLE_ATTRS)[number];
        orig: string;
      }> = [];

      mutatingInternally = true;
      try {
        // 1) Walk all Text nodes inside #root
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let curNode = walker.nextNode();
        while (curNode) {
          const textNode = curNode as Text;
          const parent = textNode.parentElement;
          if (parent && !isSkippedElement(parent)) {
            const currentVal = textNode.nodeValue || '';
            const lastApplied = appliedTextMap.get(textNode);

            // Detect fresh React updates to this text node and capture its true original string
            let orig = origTextMap.get(textNode);
            if (orig === undefined || (lastApplied !== undefined && currentVal !== lastApplied)) {
              orig = currentVal;
              origTextMap.set(textNode, orig);
            }

            if (activeLang === 'en') {
              if (orig !== currentVal) {
                textNode.nodeValue = orig;
              }
              appliedTextMap.set(textNode, orig);
            } else if (shouldTranslateUiText(orig)) {
              const cached = getCachedUiTranslation(activeLang, orig);
              if (cached) {
                if (currentVal !== cached) {
                  textNode.nodeValue = cached;
                }
                appliedTextMap.set(textNode, cached);
              } else {
                missingPhrases.push(orig.trim());
                pendingTextNodes.push({ node: textNode, orig });
              }
            }
          }
          curNode = walker.nextNode();
        }

        // 2) Translate input/textarea placeholders & button tooltips
        const elements = root.querySelectorAll('[placeholder], [title]');
        elements.forEach((el) => {
          if (isAttrSkippedElement(el)) return;
          let origRec = origAttrMap.get(el);
          let appliedRec = appliedAttrMap.get(el);
          if (!origRec) {
            origRec = {};
            origAttrMap.set(el, origRec);
          }
          if (!appliedRec) {
            appliedRec = {};
            appliedAttrMap.set(el, appliedRec);
          }

          for (const attr of TRANSLATABLE_ATTRS) {
            const val = el.getAttribute(attr);
            if (!val) continue;

            if (
              origRec[attr] === undefined ||
              (appliedRec[attr] !== undefined && val !== appliedRec[attr])
            ) {
              origRec[attr] = val;
            }
            const orig = origRec[attr]!;

            if (activeLang === 'en') {
              if (val !== orig) el.setAttribute(attr, orig);
              appliedRec[attr] = orig;
            } else if (shouldTranslateUiText(orig)) {
              const cached = getCachedUiTranslation(activeLang, orig);
              if (cached) {
                if (val !== cached) el.setAttribute(attr, cached);
                appliedRec[attr] = cached;
              } else {
                missingPhrases.push(orig.trim());
                pendingAttrs.push({ el, attr, orig });
              }
            }
          }
        });
      } finally {
        mutatingInternally = false;
      }

      // 3) Batch-translate any uncached UI strings and apply immediately
      if (activeLang !== 'en' && missingPhrases.length > 0) {
        void translateUiPhrasesBatch(activeLang, missingPhrases).then(() => {
          if (cancelled || langRef.current !== activeLang) return;
          mutatingInternally = true;
          try {
            pendingTextNodes.forEach(({ node, orig }) => {
              if (!node.isConnected) return;
              const cached = getCachedUiTranslation(activeLang, orig);
              if (cached && node.nodeValue !== cached) {
                node.nodeValue = cached;
                appliedTextMap.set(node, cached);
              }
            });
            pendingAttrs.forEach(({ el, attr, orig }) => {
              if (!el.isConnected) return;
              const cached = getCachedUiTranslation(activeLang, orig);
              if (cached && el.getAttribute(attr) !== cached) {
                el.setAttribute(attr, cached);
                const rec = appliedAttrMap.get(el) || {};
                rec[attr] = cached;
                appliedAttrMap.set(el, rec);
              }
            });
          } finally {
            mutatingInternally = false;
          }
        });
      }
    };

    const scheduleScan = () => {
      if (cancelled || mutatingInternally) return;
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(scanAndApply, 45);
    };

    // Immediate scan on language change / mount
    scanAndApply();

    // Observe dynamic route switches, modals, dropdowns, and async lists
    const observer = new MutationObserver(() => {
      if (mutatingInternally) return;
      scheduleScan();
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'title'],
    });

    return () => {
      cancelled = true;
      if (scanTimer) window.clearTimeout(scanTimer);
      observer.disconnect();
    };
  }, [language]);

  return null;
}
