import { useEffect, useRef } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { BackendAPI } from '../../../api';
import { resolveDesignVariables } from '../../../utils/design/resolveDesign';

export function ThemeInjector() {
  const designStyle = useAppStore((state) => state.designStyle);
  const customUiConfig = useAppStore((state) => state.customUiConfig);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);
  const themeMode = useAppStore((state) => state.themeMode);
  const themePreset = useAppStore((state) => state.themePreset);
  const uiScale = useAppStore((state) => state.uiScale);
  const appliedVariablesRef = useRef<string[]>([]);

  // UI size: every size token is in rem, so scaling the root font size scales the whole interface.
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = uiScale === 1 ? '' : `${uiScale * 100}%`;
    return () => {
      root.style.fontSize = '';
    };
  }, [uiScale]);

  useEffect(() => {
    // 1. CSS Variables Injection
    const root = document.documentElement;

    // Reset previously applied variables
    appliedVariablesRef.current.forEach((varName) => {
      root.style.removeProperty(varName);
    });
    root.style.removeProperty('color-scheme');
    appliedVariablesRef.current = [];

    // Resolve active preset: if customUiConfig has theme, use it; else resolve using themePreset and colorScheme: themeMode.
    const activeThemeConfig =
      isCustomUiMode && customUiConfig?.theme
        ? customUiConfig.theme
        : { preset: themePreset || 'default', colorScheme: themeMode };

    const { variables, colorScheme, style } = resolveDesignVariables(designStyle, activeThemeConfig);
    Object.entries(variables).forEach(([key, val]) => {
      root.style.setProperty(key, val);
      appliedVariablesRef.current.push(key);
    });
    root.style.setProperty('color-scheme', colorScheme);
    appliedVariablesRef.current.push('color-scheme');
    root.dataset.designStyle = style;

    // 2. Custom CSS Injection
    const existingStyle = document.getElementById('custom-ui-style');
    if (existingStyle) {
      existingStyle.remove();
    }

    let isCancelled = false;

    if (isCustomUiMode && customUiConfig?.theme?.customCssPath) {
      const loadCustomCss = async () => {
        try {
          const cssContent = await BackendAPI.readTextFile(customUiConfig.theme!.customCssPath!);
          if (isCancelled) return;
          const styleEl = document.createElement('style');
          styleEl.id = 'custom-ui-style';
          styleEl.innerHTML = cssContent;
          document.head.appendChild(styleEl);
        } catch (err) {
          if (!isCancelled) {
            console.warn('Failed to load Custom UI CSS:', err);
          }
        }
      };
      loadCustomCss();
    }

    return () => {
      isCancelled = true;
      appliedVariablesRef.current.forEach((varName) => {
        root.style.removeProperty(varName);
      });
      root.style.removeProperty('color-scheme');
      delete root.dataset.designStyle;
      appliedVariablesRef.current = [];
      const styleEl = document.getElementById('custom-ui-style');
      if (styleEl) {
        styleEl.remove();
      }
    };
  }, [customUiConfig, isCustomUiMode, themeMode, themePreset, designStyle]);

  return null;
}
