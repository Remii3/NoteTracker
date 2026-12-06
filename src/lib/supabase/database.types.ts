export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      trash_image_deletions: {
        Row: { storage_key: string; trash_id: string; created_at: string };
        Insert: { storage_key: string; trash_id: string; created_at?: string };
        Update: {
          storage_key?: string;
          trash_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      exam_plans: {
        Row: {
          id: string;
          user_id: string;
          module_id: string;
          name: string;
          exam_date: string;
          target_retention: number;
          study_weekdays: number[];
          daily_time_limit_minutes: number | null;
          daily_question_limit: number | null;
          buffer_percent: number;
          include_unassigned_questions: boolean;
          status: "active" | "completed" | "archived";
          needs_rebuild: boolean;
          plan_version: number;
          last_rebuilt_on: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          module_id: string;
          name: string;
          exam_date: string;
          target_retention?: number;
          study_weekdays?: number[];
          daily_time_limit_minutes?: number | null;
          daily_question_limit?: number | null;
          buffer_percent?: number;
          include_unassigned_questions?: boolean;
          status?: "active" | "completed" | "archived";
          needs_rebuild?: boolean;
          plan_version?: number;
          last_rebuilt_on?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["exam_plans"]["Insert"]>;
        Relationships: [];
      };
      exam_plan_topics: {
        Row: {
          exam_plan_id: string;
          user_id: string;
          topic_id: string;
          workload_points: number;
          workload_source: "automatic" | "manual";
          created_at: string;
        };
        Insert: {
          exam_plan_id: string;
          user_id: string;
          topic_id: string;
          workload_points?: number;
          workload_source?: "automatic" | "manual";
          created_at?: string;
        };
        Update: {
          workload_points?: number;
          workload_source?: "automatic" | "manual";
        };
        Relationships: [];
      };
      exam_plan_assignments: {
        Row: {
          id: string;
          exam_plan_id: string;
          user_id: string;
          topic_id: string;
          scheduled_for: string;
          position: number;
          workload_points: number;
          is_locked: boolean;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          exam_plan_id: string;
          user_id: string;
          topic_id: string;
          scheduled_for: string;
          position: number;
          workload_points: number;
          is_locked?: boolean;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["exam_plan_assignments"]["Insert"]
        >;
        Relationships: [];
      };
      exam_plan_daily_targets: {
        Row: {
          exam_plan_id: string;
          user_id: string;
          target_date: string;
          topic_count: number;
          workload_points: number;
          review_target: number;
          review_forecast_low: number;
          review_forecast_high: number;
          is_buffer_day: boolean;
          is_overloaded: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          exam_plan_id: string;
          user_id: string;
          target_date: string;
          topic_count?: number;
          workload_points?: number;
          review_target?: number;
          review_forecast_low?: number;
          review_forecast_high?: number;
          is_buffer_day?: boolean;
          is_overloaded?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["exam_plan_daily_targets"]["Insert"]
        >;
        Relationships: [];
      };
      modules: {
        Row: {
          description: string;
          id: string;
          is_pinned: boolean;
          user_id: string;
          slug: string;
          name: string;
          position: number;
          created_at: string;
          exam_date: string | null;
          trash_id: string | null;
          updated_at: string;
        };
        Insert: {
          description?: string;
          id?: string;
          is_pinned?: boolean;
          user_id: string;
          slug?: string;
          name: string;
          position: number;
          created_at?: string;
          exam_date?: string | null;
          trash_id?: string | null;
          updated_at?: string;
        };
        Update: {
          description?: string;
          is_pinned?: boolean;
          slug?: string;
          name?: string;
          position?: number;
          exam_date?: string | null;
          trash_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      questions: {
        Row: {
          id: string;
          user_id: string;
          module_id: string;
          chapter_id: string | null;
          topic_id: string | null;
          content: string;
          dedupe_key: string | null;
          explanation: string | null;
          created_at: string;
          updated_at: string;
          trash_id: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          module_id: string;
          chapter_id?: string | null;
          topic_id?: string | null;
          content: string;
          dedupe_key?: string | null;
          explanation?: string | null;
          trash_id?: string | null;
        };
        Update: {
          module_id?: string;
          chapter_id?: string | null;
          topic_id?: string | null;
          content?: string;
          dedupe_key?: string | null;
          explanation?: string | null;
          updated_at?: string;
          trash_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "questions_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "questions_topic_id_fkey";
            columns: ["topic_id"];
            isOneToOne: false;
            referencedRelation: "topics";
            referencedColumns: ["id"];
          },
        ];
      };
      question_options: {
        Row: {
          id: string;
          user_id: string;
          question_id: string;
          content: string;
          is_correct: boolean;
          position: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          question_id: string;
          content: string;
          is_correct?: boolean;
          position: number;
        };
        Update: { content?: string; is_correct?: boolean; position?: number };
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
        ];
      };
      study_sessions: {
        Row: {
          id: string;
          user_id: string;
          module_id: string;
          mode: "flashcards" | "test";
          status: "in_progress" | "completed" | "abandoned";
          configuration: Json;
          started_at: string;
          completed_at: string | null;
          trash_id: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          module_id: string;
          mode: "flashcards" | "test";
          status?: "in_progress" | "completed" | "abandoned";
          configuration?: Json;
          trash_id?: string | null;
        };
        Update: {
          status?: "in_progress" | "completed" | "abandoned";
          completed_at?: string | null;
          trash_id?: string | null;
        };
        Relationships: [];
      };
      study_session_items: {
        Row: {
          id: string;
          user_id: string;
          session_id: string;
          question_id: string | null;
          position: number;
          question_snapshot: string;
          options_snapshot: Json;
          explanation_snapshot: string | null;
          selected_option_id: string | null;
          result: "remembered" | "forgotten" | "correct" | "incorrect" | null;
          answered_at: string | null;
          chapter_id_snapshot: string | null;
          topic_id_snapshot: string | null;
          chapter_title_snapshot: string | null;
          topic_title_snapshot: string | null;
          active_duration_ms: number;
          question_elapsed_ms: number;
          answer_revealed: boolean;
          active_duration_seconds: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          session_id: string;
          question_id?: string | null;
          position: number;
          question_snapshot: string;
          options_snapshot: Json;
          explanation_snapshot?: string | null;
          chapter_id_snapshot?: string | null;
          topic_id_snapshot?: string | null;
          chapter_title_snapshot?: string | null;
          topic_title_snapshot?: string | null;
          active_duration_ms?: number;
          question_elapsed_ms?: number;
          answer_revealed?: boolean;
          active_duration_seconds?: number;
        };
        Update: {
          selected_option_id?: string | null;
          result?: "remembered" | "forgotten" | "correct" | "incorrect" | null;
          answered_at?: string | null;
          active_duration_ms?: number;
          question_elapsed_ms?: number;
          answer_revealed?: boolean;
          active_duration_seconds?: number;
        };
        Relationships: [];
      };
      study_goals: {
        Row: {
          weekly_days: number;
          last_review_reminder_at: string | null;
          review_reminder_interval_days: number;
          review_reminders_enabled: boolean;
          user_id: string;
          weekly_minutes: number;
          weekly_topics: number;
          weekly_topics_enabled: boolean;
          updated_at: string;
        };
        Insert: {
          weekly_days?: number;
          last_review_reminder_at?: string | null;
          review_reminder_interval_days?: number;
          review_reminders_enabled?: boolean;
          user_id: string;
          weekly_minutes?: number;
          weekly_topics?: number;
          weekly_topics_enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          weekly_days?: number;
          last_review_reminder_at?: string | null;
          review_reminder_interval_days?: number;
          review_reminders_enabled?: boolean;
          weekly_minutes?: number;
          weekly_topics?: number;
          weekly_topics_enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      study_task_deferrals: {
        Row: {
          user_id: string;
          task_type: "question" | "topic";
          task_id: string;
          deferred_until: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          task_type: "question" | "topic";
          task_id: string;
          deferred_until: string;
          updated_at?: string;
        };
        Update: {
          deferred_until?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fsrs_profiles: {
        Row: {
          user_id: string;
          desired_retention: number;
          parameters: number[] | null;
          parameters_version: number;
          optimized_at: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          desired_retention?: number;
          parameters?: number[] | null;
          parameters_version?: number;
          optimized_at?: string | null;
          updated_at?: string;
        };
        Update: {
          desired_retention?: number;
          parameters?: number[] | null;
          parameters_version?: number;
          optimized_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      question_review_states: {
        Row: {
          user_id: string;
          question_id: string;
          due_at: string;
          last_reviewed_at: string | null;
          stability: number;
          difficulty: number;
          elapsed_days: number;
          scheduled_days: number;
          learning_steps: number;
          repetitions: number;
          lapses: number;
          state: "new" | "learning" | "review" | "relearning";
          version: number;
          parameters_version: number;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      question_review_logs: {
        Row: {
          id: string;
          user_id: string;
          question_id: string;
          session_id: string | null;
          session_item_id: string | null;
          reviewed_at: string;
          rating: number;
          duration_seconds: number;
          state_before: string;
          state_after: string;
          due_before: string;
          due_after: string;
          stability_before: number;
          stability_after: number;
          difficulty_before: number;
          difficulty_after: number;
          elapsed_days: number;
          scheduled_days: number;
          algorithm_version: string;
          parameters_version: number;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      chapters: {
        Row: {
          description: string;
          id: string;
          module_id: string;
          position: number;
          slug: string;
          title: string;
          user_id: string;
          trash_id: string | null;
          updated_at: string;
        };
        Insert: {
          description?: string;
          id?: string;
          module_id: string;
          position: number;
          slug: string;
          title: string;
          user_id: string;
          trash_id?: string | null;
          updated_at?: string;
        };
        Update: {
          description?: string;
          id?: string;
          module_id?: string;
          position?: number;
          slug?: string;
          title?: string;
          user_id?: string;
          trash_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapters_module_owner_fkey";
            columns: ["module_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "modules";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      topics: {
        Row: {
          chapter_id: string;
          completed: boolean;
          first_completed_at: string | null;
          content: Json;
          id: string;
          position: number;
          slug: string;
          title: string;
          user_id: string;
          trash_id: string | null;
          updated_at: string;
        };
        Insert: {
          chapter_id: string;
          completed?: boolean;
          first_completed_at?: string | null;
          content?: Json;
          id?: string;
          position: number;
          slug: string;
          title: string;
          user_id: string;
          trash_id?: string | null;
          updated_at?: string;
        };
        Update: {
          chapter_id?: string;
          completed?: boolean;
          first_completed_at?: string | null;
          content?: Json;
          id?: string;
          position?: number;
          slug?: string;
          title?: string;
          user_id?: string;
          trash_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "topics_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
        ];
      };
      trash_items: {
        Row: {
          id: string;
          user_id: string;
          item_type:
            | "module"
            | "chapter"
            | "topic"
            | "image"
            | "question"
            | "study_session";
          item_id: string;
          title: string;
          deleted_at: string;
          purge_after: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      question_bank_with_rating: {
        Row: Database["public"]["Tables"]["questions"]["Row"] & {
          last_flashcard_rating: number;
        };
        Relationships: Database["public"]["Tables"]["questions"]["Relationships"];
      };
    };
    Functions: {
      get_learning_activity_statistics: {
        Args: {
          target_module_id?: string | null;
          range_days?: number;
          timezone_name?: string;
        };
        Returns: Json;
      };
      save_learning_preferences: {
        Args: {
          weekly_goal_enabled?: boolean;
          weekly_days?: number;
          desired_retention?: number;
        };
        Returns: undefined;
      };
      save_user_preferences: {
        Args: {
          weekly_goal_enabled?: boolean;
          weekly_topics?: number;
          desired_retention?: number;
        };
        Returns: undefined;
      };
      complete_trash_image_deletions: {
        Args: { deleted_keys: string[] };
        Returns: undefined;
      };
      record_module_visit: {
        Args: { target_module_id: string };
        Returns: undefined;
      };
      get_recent_modules: {
        Args: Record<string, never>;
        Returns: { id: string; slug: string; name: string; progress: number }[];
      };
      save_study_session_progress: {
        Args: { target_session_id: string; progress: Json };
        Returns: undefined;
      };
      list_study_session_summaries: {
        Args: {
          target_module_id: string;
          session_status?: string | null;
          page_offset?: number;
          page_limit?: number;
        };
        Returns: Json;
      };
      create_question_study_session: {
        Args: {
          target_module_id: string;
          study_mode: string;
          scope_mode: string;
          selected_chapter_id?: string | null;
          selected_topic_id?: string | null;
          random_chapter_count?: number;
          requested_question_count?: number | null;
          hide_flashcard_options?: boolean;
          selected_ratings?: number[];
          selected_question_ids?: string[] | null;
          question_timer_seconds?: number | null;
        };
        Returns: string;
      };

      filtered_flashcard_count: {
        Args: {
          target_module_id: string;
          selected_chapter_id?: string | null;
          selected_topic_id?: string | null;
          only_unassigned?: boolean;
          selected_ratings?: number[];
          selected_question_ids?: string[] | null;
        };
        Returns: number;
      };
      create_filtered_flashcard_session: {
        Args: {
          target_module_id: string;
          study_mode: string;
          scope_mode: string;
          selected_chapter_id?: string | null;
          selected_topic_id?: string | null;
          random_chapter_count?: number;
          requested_question_count?: number | null;
          hide_flashcard_options?: boolean;
          selected_ratings?: number[];
          selected_question_ids?: string[] | null;
        };
        Returns: string;
      };
      bulk_assign_questions: {
        Args: {
          target_module_id: string;
          question_ids: string[];
          selected_chapter_id: string;
          selected_topic_id?: string | null;
        };
        Returns: number;
      };
      approve_ai_generated_questions: {
        Args: {
          target_module_id: string;
          generated_questions: Json;
        };
        Returns: Json;
      };
      get_ai_question_generation_topics: {
        Args: {
          target_module_id: string;
          selected_topic_ids: string[];
        };
        Returns: Json;
      };
      get_exam_planning_chapters: {
        Args: {
          target_module_id: string;
          search_query?: string | null;
          after_position?: number | null;
          after_id?: string | null;
          result_limit?: number;
        };
        Returns: Json;
      };
      get_study_assessment: {
        Args: {
          target_module_id?: string | null;
          range_days?: number;
          timezone_name?: string;
        };
        Returns: Json;
      };
      get_exam_planning_scope: {
        Args: {
          target_module_id: string;
          timezone_name?: string;
        };
        Returns: Json;
      };
      get_exam_planning_topics: {
        Args: {
          target_module_id: string;
          target_chapter_ids?: string[] | null;
          timezone_name?: string;
          search_query?: string | null;
          result_limit?: number | null;
        };
        Returns: Json;
      };
      get_exam_plan_topics_page: {
        Args: {
          selected_topic_ids?: string[];
          target_module_id: string;
          target_chapter_ids?: string[] | null;
          timezone_name?: string;
          search_query?: string | null;
          after_chapter_position?: number | null;
          after_topic_position?: number | null;
          after_id?: string | null;
          result_limit?: number;
        };
        Returns: Json;
      };
      get_exam_planning_topics_page: {
        Args: {
          target_module_id: string;
          target_chapter_ids?: string[] | null;
          timezone_name?: string;
          search_query?: string | null;
          after_chapter_position?: number | null;
          after_topic_position?: number | null;
          after_id?: string | null;
          result_limit?: number;
        };
        Returns: Json;
      };
      record_fsrs_review: {
        Args: {
          target_session_item_id: string;
          review_rating: number;
          review_time: string;
          selected_option: string | null;
          duration_seconds: number;
          expected_version: number;
          used_parameters_version: number;
        };
        Returns: Json;
      };
      save_fsrs_profile: {
        Args: {
          requested_retention: number;
          optimized_parameters?: number[] | null;
        };
        Returns: number;
      };
      create_fsrs_study_session: {
        Args: {
          target_module_id: string;
          requested_question_count?: number;
          timezone_name?: string;
        };
        Returns: string;
      };
      create_chapter_with_topics: {
        Args: {
          target_module_id: string;
          new_chapter: Json;
          new_topics: Json;
        };
        Returns: undefined;
      };
      import_docx_module: {
        Args: {
          imported_chapters: Json;
          target_name: string;
          target_position: number;
        };
        Returns: string;
      };
      import_learning_module: {
        Args: {
          imported_chapters: Json;
          imported_questions: Json;
          target_name: string;
          target_position: number;
        };
        Returns: string;
      };
      import_question_module: {
        Args: {
          imported_questions: Json;
          target_name: string;
          target_position: number;
        };
        Returns: string;
      };
      import_docx_into_module: {
        Args: {
          target_module_id: string;
          imported_chapters: Json;
        };
        Returns: number;
      };
      import_questions_into_module: {
        Args: {
          target_module_id: string;
          imported_questions: Json;
        };
        Returns: number;
      };
      get_module_summaries: {
        Args: {
          target_module_id?: string | null;
          target_module_slug?: string | null;
        };
        Returns: {
          id: string;
          is_pinned: boolean;
          slug: string;
          name: string;
          module_position: number;
          chapters_count: number;
          completed_chapters_count: number;
          topics_count: number;
          completed_topics_count: number;
        }[];
      };
      get_offline_module_changes: {
        Args: {
          target_module_id: string;
          changed_since?: string | null;
          include_images?: boolean;
        };
        Returns: Json;
      };
      get_progress_statistics: {
        Args: {
          target_module_id?: string | null;
          range_days?: number;
          timezone_name?: string;
        };
        Returns: Json;
      };
      get_progress_overview_statistics: {
        Args: {
          target_module_id?: string | null;
          range_days?: number;
          timezone_name?: string;
        };
        Returns: Json;
      };
      get_progress_modules_page: {
        Args: { page_offset?: number; page_size?: number };
        Returns: {
          id: string;
          name: string;
          chapters: number;
          completed_chapters: number;
          topics: number;
          completed_topics: number;
        }[];
      };
      get_progress_chapters_page: {
        Args: {
          target_module_id: string;
          page_offset?: number;
          page_size?: number;
        };
        Returns: {
          id: string;
          module_id: string;
          title: string;
          topics: number;
          completed_topics: number;
        }[];
      };
      get_progress_topics_page: {
        Args: {
          target_module_id: string;
          sort_mode?: string;
          page_size?: number;
          after_sort_rank?: number;
          after_chapter_position?: number;
          after_topic_position?: number;
          after_topic_id?: string;
          completion_filter?: string;
        };
        Returns: {
          topic_id: string;
          chapter_id: string;
          chapter_title: string;
          title: string;
          completed: boolean;
          first_completed_at: string | null;
          sort_rank: number;
          chapter_position: number;
          topic_position: number;
        }[];
      };
      move_to_trash: {
        Args: { target_type: string; target_id: string };
        Returns: string;
      };
      move_notes_to_trash: {
        Args: { chapter_ids: string[]; topic_ids: string[] };
        Returns: undefined;
      };
      restore_trash_item: {
        Args: { target_trash_id: string };
        Returns: undefined;
      };
      purge_trash_item: {
        Args: { target_trash_id: string };
        Returns: undefined;
      };
      get_trash_image_keys: {
        Args: { target_trash_id: string };
        Returns: { storage_key: string }[];
      };
      list_trash_items_numbered_page: {
        Args: { requested_page_number?: number; requested_page_size?: number };
        Returns: Array<{
          id: string;
          item_type:
            | "module"
            | "chapter"
            | "topic"
            | "image"
            | "question"
            | "study_session";
          item_id: string;
          title: string;
          deleted_at: string;
          purge_after: string;
          source_path: string[];
          tree: Json;
          total_count: number;
        }>;
      };
      list_trash_items_page: {
        Args: {
          page_cursor_deleted_at?: string | null;
          page_cursor_id?: string | null;
          requested_page_size?: number;
        };
        Returns: Array<{
          id: string;
          item_type:
            | "module"
            | "chapter"
            | "topic"
            | "image"
            | "question"
            | "study_session";
          item_id: string;
          title: string;
          deleted_at: string;
          purge_after: string;
          source_path: string[];
          tree: Json;
          total_count: number;
        }>;
      };
      restore_trash_node: {
        Args: {
          target_trash_id: string;
          target_node_type: string;
          target_node_id: string;
        };
        Returns: undefined;
      };
      delete_notes_bulk: {
        Args: {
          chapter_ids: string[];
          topic_ids: string[];
        };
        Returns: Json;
      };
      delete_empty_module: {
        Args: { target_module_id: string };
        Returns: undefined;
      };
      delete_module_cascade: {
        Args: { target_module_id: string };
        Returns: undefined;
      };
      get_module_image_keys: {
        Args: { target_module_id: string };
        Returns: { storage_key: string }[];
      };
      get_module_gallery_images: {
        Args: {
          target_module_id: string;
          sort_mode: string;
          page_offset?: number;
          page_limit?: number;
        };
        Returns: Array<{
          id: string;
          topic_id: string;
          storage_key: string;
          original_filename: string;
          format: string;
          width: number;
          height: number;
          bytes: number;
          image_position: number;
          topic_title: string;
          topic_slug: string;
          chapter_id: string;
          chapter_title: string;
          chapter_slug: string;
        }>;
      };
      get_module_gallery_sections: {
        Args: {
          target_module_id: string;
          sort_mode: string;
          per_chapter_limit?: number;
          chapter_offset?: number;
          chapter_limit?: number;
        };
        Returns: Json;
      };
      get_chapter_gallery_images: {
        Args: {
          target_module_id: string;
          target_chapter_id: string;
          page_offset?: number;
          page_limit?: number;
        };
        Returns: Json;
      };
      get_question_bank_availability: {
        Args: {
          target_module_id: string;
          selected_chapter_id?: string | null;
          selected_topic_id?: string | null;
          only_unassigned?: boolean;
        };
        Returns: Json;
      };
      get_question_duplicate_status: {
        Args: {
          target_module_id: string;
          excluded_question_id: string | null;
          question_content: string;
          options: Json;
        };
        Returns: Json;
      };
      create_study_session: {
        Args: {
          target_module_id: string;
          study_mode: string;
          scope_mode: string;
          selected_chapter_id?: string | null;
          selected_topic_id?: string | null;
          random_chapter_count?: number;
          requested_question_count?: number | null;
          hide_flashcard_options?: boolean;
        };
        Returns: string;
      };
      save_question: {
        Args: {
          target_module_id: string;
          question_id: string | null;
          question_content: string;
          question_explanation: string;
          selected_chapter_id: string | null;
          selected_topic_id: string | null;
          options: Json;
        };
        Returns: string;
      };
      get_chapters_page: {
        Args: {
          target_module_id: string;
          page_offset?: number;
          page_size?: number;
          search_query?: string;
          sort_mode?: string;
          search_topics?: boolean;
          target_chapter_id?: string;
          selected_chapter_ids?: string[];
        };
        Returns: Json;
      };
      move_topic_image_relative: {
        Args: {
          target_topic_id: string;
          moved_image_id: string;
          anchor_image_id: string;
          insert_before: boolean;
        };
        Returns: undefined;
      };
      move_chapter_relative: {
        Args: {
          target_module_id: string;
          moved_chapter_id: string;
          anchor_chapter_id: string;
          insert_before: boolean;
        };
        Returns: undefined;
      };
      get_chapter_summaries: {
        Args: { target_module_id: string };
        Returns: Json;
      };
      get_learning_summary: {
        Args: { target_module_id: string };
        Returns: Json;
      };
      get_study_statistics: {
        Args: {
          target_module_id?: string | null;
          range_days?: number;
          study_mode?: string | null;
          timezone_name?: string;
        };
        Returns: Json;
      };
      get_topic_navigation: {
        Args: { target_module_id: string; current_topic_id: string };
        Returns: Json;
      };
      get_today_scheduled_topics: {
        Args: { scheduled_on: string };
        Returns: Json;
      };
      get_today_dashboard: {
        Args: { timezone_name?: string };
        Returns: Json;
      };
      save_topic_content: {
        Args: {
          target_chapter_id: string;
          target_topic_id: string;
          new_content: Json;
          expected_content: Json;
        };
        Returns: boolean;
      };
      save_exam_plan: {
        Args: { plan_payload: Json };
        Returns: string;
      };
      move_topic: {
        Args: {
          moved_topic_id: string;
          source_chapter_id: string;
          source_topic_ids: string[];
          target_chapter_id: string;
          target_slug: string;
          target_topic_ids: string[];
        };
        Returns: undefined;
      };
      reorder_chapters: {
        Args: { chapter_ids: string[] };
        Returns: undefined;
      };
      reorder_modules: {
        Args: { module_ids: string[] };
        Returns: undefined;
      };
      reorder_topic_images: {
        Args: { target_topic_id: string; image_ids: string[] };
        Returns: undefined;
      };
      reorder_topics: {
        Args: { target_chapter_id: string; topic_ids: string[] };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
