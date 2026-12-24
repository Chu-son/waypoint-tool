import { useState, useEffect, useCallback } from 'react';

export type ResponsiveTier = 'compact' | 'normal' | 'wide';

export interface ResponsiveThresholds {
  compact: number;
  normal: number;
}

const DEFAULT_THRESHOLDS: ResponsiveThresholds = {
  compact: 600,
  normal: 900,
};

/**
 * 対象要素の実際のレンダリング幅（px）を ResizeObserver で監視し、
 * 'compact' (< compactThreshold), 'normal' (compact ~ normal), 'wide' (>= normalThreshold)
 * の3段階のレスポンシブティアを動的に返します。
 *
 * `containerRef` はコールバック ref なので、あとから描かれた要素（モードに入ったときだけ出るツールバー等）も
 * 描かれた時点から監視します。
 */
export function useResponsiveContainer<T extends HTMLElement = HTMLDivElement>(
  thresholds: ResponsiveThresholds = DEFAULT_THRESHOLDS,
) {
  const [element, setElement] = useState<T | null>(null);
  const containerRef = useCallback((el: T | null) => setElement(el), []);
  // Null until the container is measured; it is then taken as wide.
  const [width, setWidth] = useState<number | null>(null);

  useEffect(() => {
    if (!element) return;

    // absolute要素の場合は親要素の利用可能幅を監視、そうでなければ要素自身の幅を監視
    const targetEl = element.parentElement || element;

    // 初期幅の設定
    const initialWidth = targetEl.getBoundingClientRect().width;
    if (initialWidth > 0) setWidth(initialWidth);

    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setWidth(entry.contentRect.width);
    });

    observer.observe(targetEl);
    return () => observer.disconnect();
  }, [element]);

  const tier: ResponsiveTier =
    width === null ? 'wide' : width < thresholds.compact ? 'compact' : width < thresholds.normal ? 'normal' : 'wide';

  return {
    containerRef,
    tier,
    width: width ?? thresholds.normal,
    isCompact: tier === 'compact',
    isNormal: tier === 'normal',
    isWide: tier === 'wide',
  };
}
