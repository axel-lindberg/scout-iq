/**
 * Dev-only Predictions page with a variant switcher (?variant=a|b|c|d|original). Mounted from
 * `app/routes.tsx` behind `import.meta.env.DEV`, so none of this ships in a production build.
 * Every variant sets <html data-theme="lab"> (shared/theme.css), which also rethemes the shared
 * header and chat so the whole screen can be judged, not just the panel.
 */
import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { ScoutPage } from "../../pages/ScoutPage";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./lab.css";
import "./shared/theme.css";
import { Switcher, type Background } from "./Switcher";
import { readVariant, type VariantId } from "./variants";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const PAGES: Record<VariantId, () => React.JSX.Element> = {
  original: ScoutPage,
  a: VariantA,
  b: VariantB,
  c: VariantC,
};

export default function DesignLab() {
  const [params, setParams] = useSearchParams();
  const variant = readVariant(`?${params.toString()}`);
  const background: Background = params.get("bg") === "black" ? "black" : "charcoal";

  useEffect(() => {
    const html = document.documentElement;
    if (variant === "original") {
      delete html.dataset.variant;
      delete html.dataset.theme;
    } else {
      html.dataset.variant = variant;
      html.dataset.theme = "lab";
    }
    if (background === "black") html.dataset.bg = "black";
    else delete html.dataset.bg;
    return () => {
      delete html.dataset.variant;
      delete html.dataset.theme;
      delete html.dataset.bg;
    };
  }, [variant, background]);

  const Page = PAGES[variant];
  return (
    <>
      <Page key={variant} />
      <Switcher
        current={variant}
        background={background}
        onBackground={(b) => {
          setParams(
            (p) => {
              if (b === "black") p.set("bg", "black");
              else p.delete("bg");
              return p;
            },
            { replace: true },
          );
        }}
        onChange={(v) => {
          setParams(
            (p) => {
              if (v === "original") p.delete("variant");
              else p.set("variant", v);
              return p;
            },
            { replace: true },
          );
        }}
      />
    </>
  );
}
