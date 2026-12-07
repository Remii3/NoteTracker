import { WorkspacePage } from "@/layout/workspace-page";
import { GalleryPage as Gallery } from "@/features/notes/components/gallery-page";
import { useModuleContext } from "@/features/notes/components/module-context";
import { Link, useSearchParams } from "react-router";
import {
  modulePath,
  isResourceId,
  topicPath,
} from "@/features/navigation/paths";
import { TopicImagesSection } from "@/features/notes/components/topic-images-section";
import { WorkspaceBreadcrumb } from "@/features/notes/components/workspace-breadcrumb";
import {
  workspaceContentClass,
  workspaceTitleClass,
} from "@/layout/workspace-page-styles";
import { Input } from "@/components/ui/input";

export function GalleryPage() {
  const [params] = useSearchParams();
  const {
    moduleId,
    sortMode,
    imagesService,
    openChapter,
    moduleName,
    isEditing,
  } = useModuleContext();
  const topicId = params.get("topic");
  const topicTitle = params.get("q") || "Wybrany temat";

  if (topicId && isResourceId(topicId))
    return (
      <WorkspacePage>
        <div className={`${workspaceContentClass} space-y-6`}>
          <div>
            <WorkspaceBreadcrumb
              moduleId={moduleId}
              moduleName={moduleName}
              pages={[{ label: "Galeria" }]}
            />
            <h1 className={workspaceTitleClass}>Galeria</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              aria-label="Filtr galerii: temat"
              value={topicTitle}
              readOnly
              className="sm:max-w-sm"
            />
            <Link
              to={modulePath(moduleId, "gallery")}
              className="text-sm hover:underline"
            >
              Wyczyść filtr tematu
            </Link>
            <Link to={topicPath(topicId)} className="text-sm hover:underline">
              Wróć do tematu
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">
            Wszystkie zdjęcia tematu „{topicTitle}”.
          </p>
          <TopicImagesSection
            key={`${moduleId}:${topicId}`}
            topicId={topicId}
            isEditing={isEditing}
            service={imagesService}
          />
        </div>
      </WorkspacePage>
    );

  return (
    <Gallery
      key={`${moduleId}:${sortMode}`}
      moduleId={moduleId}
      moduleName={moduleName}
      sortMode={sortMode}
      isEditing={isEditing}
      service={imagesService}
      onOpenTopic={openChapter}
    />
  );
}
