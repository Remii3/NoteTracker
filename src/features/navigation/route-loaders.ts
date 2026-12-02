export const routeLoaders = {
  settingsPage: () =>
    import("@/pages/settings/settings-page").then(({ SettingsPage }) => ({
      Component: SettingsPage,
    })),
  startPage: () =>
    import("@/pages/onboarding/start-page").then(({ StartPage }) => ({
      Component: StartPage,
    })),
  welcomePage: () =>
    import("@/pages/onboarding/welcome-page").then(({ WelcomePage }) => ({
      Component: WelcomePage,
    })),
  modulesPage: () =>
    import("@/pages/modules/modules-page").then(({ ModulesPage }) => ({
      Component: ModulesPage,
    })),
  examCalendarPage: () =>
    import("@/pages/exam-plans/exam-calendar-page").then(
      ({ ExamCalendarPage }) => ({ Component: ExamCalendarPage }),
    ),
  statisticsPage: () =>
    import("@/pages/statistics/statistics-page").then(({ StatisticsPage }) => ({
      Component: StatisticsPage,
    })),
  trashPage: () =>
    import("@/pages/trash/trash-page").then(({ TrashPage }) => ({
      Component: TrashPage,
    })),
  modulePage: () =>
    import("@/pages/module/module-page").then(({ ModulePage }) => ({
      Component: ModulePage,
    })),
  chaptersPage: () =>
    import("@/pages/module/chapters-page").then(({ ChaptersPage }) => ({
      Component: ChaptersPage,
    })),
  chapterPage: () =>
    import("@/pages/module/chapter-page").then(({ ChapterPage }) => ({
      Component: ChapterPage,
    })),
  galleryPage: () =>
    import("@/pages/module/gallery-page").then(({ GalleryPage }) => ({
      Component: GalleryPage,
    })),
  moduleStatisticsPage: () =>
    import("@/pages/module/module-statistics-page").then(
      ({ ModuleStatisticsPage }) => ({ Component: ModuleStatisticsPage }),
    ),
  examPlansPage: () =>
    import("@/pages/exam-plans/exam-plans-page").then(({ ExamPlansPage }) => ({
      Component: ExamPlansPage,
    })),
  questionsPage: () =>
    import("@/pages/module/questions-page").then(({ QuestionsPage }) => ({
      Component: QuestionsPage,
    })),
  questionHistoryPage: () =>
    import("@/pages/module/question-history-page").then(
      ({ QuestionHistoryPage }) => ({ Component: QuestionHistoryPage }),
    ),
  studySessionPage: () =>
    import("@/pages/module/study-session-page").then(
      ({ StudySessionPage }) => ({ Component: StudySessionPage }),
    ),
};
