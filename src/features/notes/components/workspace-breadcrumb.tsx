import { Fragment } from "react";
import { Link } from "react-router";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { modulePath, chapterPath } from "@/features/navigation/paths";

export function WorkspaceBreadcrumb({
  moduleId,
  moduleName,
  chapter,
  topic,
  pages = [],
}: {
  moduleId: string;
  moduleName?: string;
  chapter?: { id: string; title: string };
  topic?: { title: string };
  pages?: Array<{ label: string; to?: string }>;
}) {
  const items = [
    {
      label: moduleName ?? "Moduł",
      to: chapter || pages.length ? modulePath(moduleId) : undefined,
    },
    ...(chapter
      ? [
          {
            label: chapter.title,
            to: topic ? chapterPath(chapter.id) : undefined,
          },
        ]
      : []),
    ...(topic ? [{ label: topic.title, to: undefined }] : []),
    ...pages,
  ];
  return (
    <Breadcrumb className="mb-2" aria-label="Ścieżka nawigacji">
      <BreadcrumbList>
        {items.map((item, index) => (
          <Fragment key={index}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem className="min-w-0">
              {item.to ? (
                <BreadcrumbLink
                  className="break-words rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  render={<Link to={item.to} />}
                >
                  {item.label}
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage className="break-words">
                  {item.label}
                </BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
