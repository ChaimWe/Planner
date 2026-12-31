import { startTransition, useEffect, useState } from 'react';

/** False in the first drawing of something that is not on screen yet, and true right after it. The page is seen sooner, and a
 *  click in between does not wait: the browser stops this drawing to answer it. Once true, it stays so. */
export const useLater = (later: boolean) => {
  const [now, setNow] = useState(!later);
  useEffect(() => {
    if (!now) startTransition(() => setNow(true));
  }, [now]);
  return now;
};
