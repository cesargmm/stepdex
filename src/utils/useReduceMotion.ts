import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether the phone asks for less movement. Null until it says: nothing should move before. */
export function useReduceMotion(): boolean | null {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    const say = (value: boolean) => mounted && setReduce(value);
    AccessibilityInfo.isReduceMotionEnabled().then(say, () => say(false));
    return () => {
      mounted = false;
    };
  }, []);
  return reduce;
}
