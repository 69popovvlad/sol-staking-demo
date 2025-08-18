import { useEffect, useRef, useState, useCallback } from "react";
import { BN } from "@coral-xyz/anchor";

type AnimatableValue = number | string | BN;

interface AnimationConfig {
  duration?: number; // milliseconds
  easing?: (t: number) => number;
  decimals?: number; // for formatting numbers
  disabled?: boolean; // to disable animation completely
}

// Easing functions
const easings = {
  linear: (t: number) => t,
  easeOut: (t: number) => 1 - Math.pow(1 - t, 3),
  easeInOut: (t: number) =>
    t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  bounce: (t: number) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) {
      return n1 * t * t;
    } else if (t < 2 / d1) {
      return n1 * (t -= 1.5 / d1) * t + 0.75;
    } else if (t < 2.5 / d1) {
      return n1 * (t -= 2.25 / d1) * t + 0.9375;
    } else {
      return n1 * (t -= 2.625 / d1) * t + 0.984375;
    }
  },
};

// Helper function to shift decimal places (assuming this is what your shift function does)
const shift = (raw: string | number | bigint, decimals: number): number => {
  return Number(raw) / Math.pow(10, decimals);
};

/** Human-readable token formatter with metric suffixes. */
const formatToken = (
  raw: string | number | bigint,
  decimals: number,
  fraction = 2
): string => {
  const num = shift(raw, decimals);

  const withSuffix = (n: number, div: number, s: string) =>
    `${(n / div).toFixed(fraction)} ${s}`;

  if (num >= 1e12) return withSuffix(num, 1e12, "T");
  if (num >= 1e9) return withSuffix(num, 1e9, "B");
  if (num >= 1e6) return withSuffix(num, 1e6, "M");
  if (num >= 1e3) return withSuffix(num, 1e3, "K");

  return num.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: fraction,
  });
};

// Helper functions to work with different value types
const parseValue = (value: AnimatableValue): number => {
  if (typeof value === "number") return value;
  if (typeof value === "string") return parseFloat(value) || 0;
  if (value instanceof BN) return value.toNumber();
  return 0;
};

const formatValue = (
  value: number,
  originalValue: AnimatableValue,
  decimals?: number
): AnimatableValue => {
  if (originalValue instanceof BN) {
    return new BN(Math.round(value));
  }
  if (typeof originalValue === "string") {
    return decimals !== undefined ? value.toFixed(decimals) : value.toString();
  }
  return decimals !== undefined ? parseFloat(value.toFixed(decimals)) : value;
};

// Main hook that replaces useState
export const useAnimatedState = <T extends AnimatableValue>(
  initialValue: T,
  config: AnimationConfig = {}
): [T, (newValue: T | ((prev: T) => T)) => void] => {
  const {
    duration = 800,
    easing = easings.easeOut,
    decimals,
    disabled = false,
  } = config;

  const [targetValue, setTargetValue] = useState<T>(initialValue);
  const [displayValue, setDisplayValue] = useState<T>(initialValue);

  const animationRef = useRef<number | null>(null);
  const startValueRef = useRef<number>(parseValue(initialValue));
  const startTimeRef = useRef<number>(0);

  // Setter function that mimics useState behavior
  const setValue = useCallback((newValue: T | ((prev: T) => T)) => {
    setTargetValue((prevTarget) => {
      const actualNewValue =
        typeof newValue === "function"
          ? (newValue as (prev: T) => T)(prevTarget)
          : newValue;
      return actualNewValue;
    });
  }, []);

  useEffect(() => {
    // If animation is disabled, update display value immediately
    if (disabled) {
      setDisplayValue(targetValue);
      return;
    }

    const targetNum = parseValue(targetValue);
    const startNum = parseValue(displayValue);

    // If values are the same, no animation needed
    if (Math.abs(targetNum - startNum) < 0.001) {
      setDisplayValue(targetValue);
      return;
    }

    // Cancel previous animation
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }

    startValueRef.current = startNum;
    startTimeRef.current = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTimeRef.current;
      const progress = Math.min(elapsed / duration, 1);

      const easedProgress = easing(progress);
      const currentNum =
        startValueRef.current +
        (targetNum - startValueRef.current) * easedProgress;

      setDisplayValue(formatValue(currentNum, targetValue, decimals) as T);

      if (progress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        // Ensure we end with exact target value
        setDisplayValue(targetValue);
        animationRef.current = null;
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [targetValue, duration, easing, decimals, disabled]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  return [displayValue, setValue];
};

// Convenience hooks for specific types with predefined configs
export const useAnimatedNumber = (
  initialValue: number,
  config: Omit<AnimationConfig, "decimals"> & { decimals?: number } = {}
) => {
  return useAnimatedState(initialValue, config);
};

export const useAnimatedString = (
  initialValue: string,
  config: AnimationConfig = {}
) => {
  return useAnimatedState(initialValue, { decimals: 2, ...config });
};

export const useAnimatedBN = (
  initialValue: BN,
  config: Omit<AnimationConfig, "decimals"> = {}
) => {
  return useAnimatedState(initialValue, config);
};

// Hook with predefined common configurations
export const useAnimatedCounter = (initialValue: number = 0) => {
  return useAnimatedState(initialValue, {
    duration: 600,
    decimals: 0,
    easing: easings.easeOut,
  });
};

export const useAnimatedPercentage = (initialValue: string = "0.00") => {
  return useAnimatedState(initialValue, {
    duration: 800,
    decimals: 2,
    easing: easings.easeInOut,
  });
};

export const useAnimatedCurrency = (initialValue: string = "0.00") => {
  return useAnimatedState(initialValue, {
    duration: 1000,
    decimals: 2,
    easing: easings.easeOut,
  });
};

// Modified useAnimatedTokens with formatToken support
export const useAnimatedTokens = (
  initialValue: BN = new BN(0),
  decimals: number,
  fraction: number = 2
): [string, (newValue: BN | ((prev: BN) => BN)) => void] => {
  const [targetValue, setTargetValue] = useState<BN>(initialValue);
  const [displayValue, setDisplayValue] = useState<string>(
    formatToken(initialValue.toString(), decimals, fraction)
  );

  const animationRef = useRef<number | null>(null);
  const startValueRef = useRef<number>(initialValue.toNumber());
  const startTimeRef = useRef<number>(0);

  const duration = 1200;
  const easing = easings.easeInOut;

  // Setter function that mimics useState behavior for BN
  const setValue = useCallback((newValue: BN | ((prev: BN) => BN)) => {
    setTargetValue((prevTarget) => {
      const actualNewValue =
        typeof newValue === "function"
          ? (newValue as (prev: BN) => BN)(prevTarget)
          : newValue;
      return actualNewValue;
    });
  }, []);

  useEffect(() => {
    const targetNum = targetValue.toNumber();
    const currentDisplayBN = new BN(startValueRef.current);
    const startNum = currentDisplayBN.toNumber();

    // If values are the same, no animation needed
    if (Math.abs(targetNum - startNum) < 0.001) {
      setDisplayValue(formatToken(targetValue.toString(), decimals, fraction));
      return;
    }

    // Cancel previous animation
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }

    // Start animation from current display value, not from 0
    startValueRef.current = startNum;
    startTimeRef.current = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTimeRef.current;
      const progress = Math.min(elapsed / duration, 1);

      const easedProgress = easing(progress);
      const currentNum =
        startValueRef.current +
        (targetNum - startValueRef.current) * easedProgress;

      // Create intermediate BN for formatting
      const intermediateBN = new BN(Math.round(currentNum));
      setDisplayValue(
        formatToken(intermediateBN.toString(), decimals, fraction)
      );

      if (progress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        // Ensure we end with exact target value formatted
        setDisplayValue(
          formatToken(targetValue.toString(), decimals, fraction)
        );
        startValueRef.current = targetValue.toNumber(); // Update for next animation
        animationRef.current = null;
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [targetValue, decimals, fraction]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  return [displayValue, setValue];
};

// Export easings for custom usage
export { easings };
