import { AppHeaderCenter } from "@/layout/app-header-actions";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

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
  const visible = sections.filter(
    (section) => showQuestions || section.id !== "questions",
  );

  return (
    <AppHeaderCenter>
      <nav aria-label="Sekcje tematu" className="flex min-w-0 items-center">
        <div className="hidden items-center gap-3 md:flex">
          {visible.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "text-muted-foreground hover:text-foreground",
              })}
            >
              {section.label}
            </a>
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
                  render={<a href={`#${section.id}`} />}
                >
                  {section.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>
    </AppHeaderCenter>
  );
}
