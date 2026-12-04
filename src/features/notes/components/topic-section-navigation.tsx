import { useRef } from "react";
import { AppHeaderCenter } from "@/layout/app-header-actions";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";

const sections = [
  { id: "note", label: "Notatka" },
  { id: "images", label: "Zdjęcia" },
  { id: "questions", label: "Pytania" },
];

export function TopicSectionNavigation({
  showQuestions = true,
}: {
  showQuestions?: boolean;
}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const visible = sections.filter(
    (section) => showQuestions || section.id !== "questions",
  );

  function goToSection(id: string) {
    const main = anchorRef.current?.closest("main");
    const target = main?.querySelector<HTMLElement>(
      `[data-topic-section="${id}"]`,
    );
    if (!main || !target) return;
    target.focus({ preventScroll: true });
    const nextTop = Math.max(
      0,
      main.scrollTop +
        target.getBoundingClientRect().top -
        main.getBoundingClientRect().top -
        12,
    );
    main.scrollTo({
      top: nextTop,
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  return (
    <>
      <span ref={anchorRef} hidden />
      <AppHeaderCenter>
        <nav aria-label="Sekcje tematu" className="flex min-w-0 items-center">
          <div className="hidden items-center gap-3 md:flex">
            {visible.map((section) => (
              <Button
                key={section.id}
                type="button"
                size="sm"
                variant="ghost"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => goToSection(section.id)}
              >
                {section.label}
              </Button>
            ))}
          </div>
          <div className="md:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Przejdź do sekcji tematu"
                  />
                }
              >
                Sekcje
                <ChevronDown />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {visible.map((section) => (
                  <DropdownMenuItem
                    key={section.id}
                    onClick={() => goToSection(section.id)}
                  >
                    {section.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </nav>
      </AppHeaderCenter>
    </>
  );
}
