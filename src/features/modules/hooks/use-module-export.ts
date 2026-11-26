import { useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast-manager";
import type { TopicImagesService } from "@/features/notes/data/topic-images-service";
import type { TopicImage } from "@/features/notes/types/topic-image";
import type { Module, ModulesRepository } from "../data/modules-repository";

export function useModuleExport(
  repository: ModulesRepository,
  imagesService?: TopicImagesService,
) {
  const pending = useRef(false);
  const mutation = useMutation({
    mutationFn: async (module: Module) => {
      const imagesByTopic = new Map<string, TopicImage[]>();
      try {
        const data = await repository.getExportData(module.id);
        let omittedImages = false;
        if (imagesService) {
          const topics = data.chapters.flatMap((chapter) => chapter.topics);
          const results = await Promise.allSettled(
            topics.map((topic) => imagesService.list(topic.id)),
          );
          results.forEach((result, index) => {
            if (result.status === "fulfilled")
              imagesByTopic.set(topics[index].id, result.value);
            else omittedImages = true;
          });
        }
        const { downloadModuleDocx } = await import("../export/docx-export");
        await downloadModuleDocx(data, imagesByTopic);
        return omittedImages;
      } finally {
        for (const images of imagesByTopic.values()) {
          for (const image of images) {
            if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
          }
        }
      }
    },
    onSuccess: (omittedImages, module) => {
      toast.add({
        data: { type: omittedImages ? "warning" : "success" },
        description: omittedImages
          ? `Wyeksportowano „${module.name}”, ale części materiałów nie udało się dołączyć.`
          : `Wyeksportowano moduł „${module.name}”.`,
      });
    },
    onError: (_, module) => {
      toast.add({
        data: { type: "error" },
        description: `Nie udało się wyeksportować modułu „${module.name}”.`,
      });
    },
    onSettled: () => {
      pending.current = false;
    },
  });

  return {
    exportingModuleId: mutation.isPending ? mutation.variables.id : null,
    exportModule: (module: Module) => {
      if (pending.current) return;
      pending.current = true;
      mutation.mutate(module);
    },
  };
}
