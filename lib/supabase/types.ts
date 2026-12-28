export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Appearance = {
  story_id: string;
  character_id: string;
  image_path: string | null;
  era: string | null;
};
type AppearanceRow = Appearance & { user_id: string; revision: number };

export type Database = {
  public: {
    Tables: {
      story_appearances: {
        Row: AppearanceRow & { created_at: string };
        Insert: Appearance;
        Update: never;
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          date_of_birth: string | null;
          bio: string | null;
          accessibility_prefs: Json | null;
          subscription_tier: "free" | "storyteller" | "family_legacy" | "legacy_forever";
          onboarding_complete: boolean;
          last_active_at: string | null;
          elevenlabs_voice_id: string | null;
          voice_clone_tier: "basic" | "enhanced" | null;
          voice_preference: "male" | "female" | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          date_of_birth?: string | null;
          bio?: string | null;
          accessibility_prefs?: Json | null;
          subscription_tier?: "free" | "storyteller" | "family_legacy" | "legacy_forever";
          onboarding_complete?: boolean;
          last_active_at?: string | null;
          elevenlabs_voice_id?: string | null;
          voice_clone_tier?: "basic" | "enhanced" | null;
          voice_preference?: "male" | "female" | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          date_of_birth?: string | null;
          bio?: string | null;
          accessibility_prefs?: Json | null;
          subscription_tier?: "free" | "storyteller" | "family_legacy" | "legacy_forever";
          onboarding_complete?: boolean;
          last_active_at?: string | null;
          elevenlabs_voice_id?: string | null;
          voice_clone_tier?: "basic" | "enhanced" | null;
          voice_preference?: "male" | "female" | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      recordings: {
        Row: {
          id: string;
          user_id: string;
          storage_path: string;
          duration_seconds: number;
          file_size_bytes: number;
          mime_type: string;
          transcription: string | null;
          transcription_meta: Json | null;
          status: "uploading" | "uploaded" | "transcribing" | "transcribed" | "failed";
          prompt_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          storage_path: string;
          duration_seconds: number;
          file_size_bytes: number;
          mime_type: string;
          transcription?: string | null;
          transcription_meta?: Json | null;
          status?: "uploading" | "uploaded" | "transcribing" | "transcribed" | "failed";
          prompt_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          storage_path?: string;
          duration_seconds?: number;
          file_size_bytes?: number;
          mime_type?: string;
          transcription?: string | null;
          transcription_meta?: Json | null;
          status?: "uploading" | "uploaded" | "transcribing" | "transcribed" | "failed";
          prompt_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recordings_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stories: {
        Row: {
          id: string;
          recording_id: string;
          user_id: string;
          title: string;
          written_content: string;
          summary: string;
          themes: string[];
          characters: Json;
          time_period: string | null;
          location: string | null;
          life_chapter: "childhood" | "youth" | "career" | "family" | "adventures" | "wisdom";
          podcast_script: string | null;
          podcast_audio_path: string | null;
          notebook_prompt: string | null;
          share_clip_path: string | null;
          visibility: "private" | "family" | "public";
          status: "generating" | "ready" | "failed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          recording_id: string;
          user_id: string;
          title: string;
          written_content: string;
          summary: string;
          themes?: string[];
          characters?: Json;
          time_period?: string | null;
          location?: string | null;
          life_chapter?: "childhood" | "youth" | "career" | "family" | "adventures" | "wisdom";
          podcast_script?: string | null;
          podcast_audio_path?: string | null;
          notebook_prompt?: string | null;
          share_clip_path?: string | null;
          visibility?: "private" | "family" | "public";
          status?: "generating" | "ready" | "failed";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          recording_id?: string;
          user_id?: string;
          title?: string;
          written_content?: string;
          summary?: string;
          themes?: string[];
          characters?: Json;
          time_period?: string | null;
          location?: string | null;
          life_chapter?: "childhood" | "youth" | "career" | "family" | "adventures" | "wisdom";
          podcast_script?: string | null;
          podcast_audio_path?: string | null;
          notebook_prompt?: string | null;
          share_clip_path?: string | null;
          visibility?: "private" | "family" | "public";
          status?: "generating" | "ready" | "failed";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stories_recording_id_fkey";
            columns: ["recording_id"];
            isOneToOne: true;
            referencedRelation: "recordings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stories_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      collections: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          icon: string | null;
          is_default: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string | null;
          icon?: string | null;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string | null;
          icon?: string | null;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collections_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      collection_recordings: {
        Row: {
          collection_id: string;
          recording_id: string;
          position: number;
          added_at: string;
        };
        Insert: {
          collection_id: string;
          recording_id: string;
          position?: number;
          added_at?: string;
        };
        Update: {
          collection_id?: string;
          recording_id?: string;
          position?: number;
          added_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collection_recordings_collection_id_fkey";
            columns: ["collection_id"];
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_recordings_recording_id_fkey";
            columns: ["recording_id"];
            referencedRelation: "recordings";
            referencedColumns: ["id"];
          },
        ];
      };
      characters: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          aliases: string[];
          role: string | null;
          physical_description: string | null;
          era_notes: string | null;
          reference_image_path: string | null;
          locked_seed: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          aliases?: string[];
          role?: string | null;
          physical_description?: string | null;
          era_notes?: string | null;
          reference_image_path?: string | null;
          locked_seed?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          aliases?: string[];
          role?: string | null;
          physical_description?: string | null;
          era_notes?: string | null;
          reference_image_path?: string | null;
          locked_seed?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "characters_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      character_photos: {
        Row: {
          id: string;
          character_id: string;
          user_id: string;
          image_path: string;
          era_label: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          character_id: string;
          user_id: string;
          image_path: string;
          era_label?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          character_id?: string;
          user_id?: string;
          image_path?: string;
          era_label?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "character_photos_character_id_fkey";
            columns: ["character_id"];
            referencedRelation: "characters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "character_photos_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      story_scenes: {
        Row: {
          approved_path: string | null;
          reference_path: string | null;
          direction: string | null;
          id: string;
          story_id: string;
          index: number;
          start_ms: number;
          end_ms: number;
          setting: string | null;
          beat: string | null;
          characters_present: string[];
          image_prompt: string | null;
          image_path: string | null;
          seed: number | null;
          status: "pending" | "generating" | "done" | "failed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          approved_path?: string | null;
          reference_path?: string | null;
          direction?: string | null;
          id?: string;
          story_id: string;
          index: number;
          start_ms: number;
          end_ms: number;
          setting?: string | null;
          beat?: string | null;
          characters_present?: string[];
          image_prompt?: string | null;
          image_path?: string | null;
          seed?: number | null;
          status?: "pending" | "generating" | "done" | "failed";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          approved_path?: string | null;
          reference_path?: string | null;
          direction?: string | null;
          id?: string;
          story_id?: string;
          index?: number;
          start_ms?: number;
          end_ms?: number;
          setting?: string | null;
          beat?: string | null;
          characters_present?: string[];
          image_prompt?: string | null;
          image_path?: string | null;
          seed?: number | null;
          status?: "pending" | "generating" | "done" | "failed";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "story_scenes_story_id_fkey";
            columns: ["story_id"];
            referencedRelation: "stories";
            referencedColumns: ["id"];
          },
        ];
      };
      story_videos: {
        Row: {
          stage: string;
          cast_snapshot: Json;
          frame_manifest: Json;
          id: string;
          story_id: string;
          video_path: string | null;
          thumbnail_path: string | null;
          watermark_variant: string | null;
          duration_ms: number | null;
          render_version: number;
          status: "rendering" | "ready" | "failed" | "review";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          stage?: string;
          cast_snapshot?: Json;
          frame_manifest?: Json;
          id?: string;
          story_id: string;
          video_path?: string | null;
          thumbnail_path?: string | null;
          watermark_variant?: string | null;
          duration_ms?: number | null;
          render_version?: number;
          status?: "rendering" | "ready" | "failed" | "review";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          stage?: string;
          cast_snapshot?: Json;
          frame_manifest?: Json;
          id?: string;
          story_id?: string;
          video_path?: string | null;
          thumbnail_path?: string | null;
          watermark_variant?: string | null;
          duration_ms?: number | null;
          render_version?: number;
          status?: "rendering" | "ready" | "failed" | "review";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "story_videos_story_id_fkey";
            columns: ["story_id"];
            referencedRelation: "stories";
            referencedColumns: ["id"];
          },
        ];
      };
      story_questions: {
        Row: {
          id: string;
          user_id: string;
          story_id: string | null;
          character_id: string | null;
          question_text: string;
          answer_text: string | null;
          status: "pending" | "answered" | "dismissed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          story_id?: string | null;
          character_id?: string | null;
          question_text: string;
          answer_text?: string | null;
          status?: "pending" | "answered" | "dismissed";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          story_id?: string | null;
          character_id?: string | null;
          question_text?: string;
          answer_text?: string | null;
          status?: "pending" | "answered" | "dismissed";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "story_questions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "story_questions_story_id_fkey";
            columns: ["story_id"];
            referencedRelation: "stories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "story_questions_character_id_fkey";
            columns: ["character_id"];
            referencedRelation: "characters";
            referencedColumns: ["id"];
          },
        ];
      };
      family_groups: {
        Row: {
          id: string;
          name: string;
          owner_id: string;
          invite_code: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          owner_id: string;
          invite_code?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          owner_id?: string;
          invite_code?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "family_groups_owner_id_fkey";
            columns: ["owner_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      family_members: {
        Row: {
          family_group_id: string;
          user_id: string;
          role: "owner" | "storyteller" | "listener" | "heir";
          relationship: string | null;
          created_at: string;
        };
        Insert: {
          family_group_id: string;
          user_id: string;
          role?: "owner" | "storyteller" | "listener" | "heir";
          relationship?: string | null;
          created_at?: string;
        };
        Update: {
          family_group_id?: string;
          user_id?: string;
          role?: "owner" | "storyteller" | "listener" | "heir";
          relationship?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "family_members_family_group_id_fkey";
            columns: ["family_group_id"];
            referencedRelation: "family_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_members_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      designated_heirs: {
        Row: {
          id: string;
          owner_id: string;
          heir_email: string;
          heir_user_id: string | null;
          transfer_trigger: "inactivity" | "manual" | "date";
          inactivity_months: number;
          transfer_date: string | null;
          status: "pending" | "notified" | "transferred" | "revoked";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          heir_email: string;
          heir_user_id?: string | null;
          transfer_trigger?: "inactivity" | "manual" | "date";
          inactivity_months?: number;
          transfer_date?: string | null;
          status?: "pending" | "notified" | "transferred" | "revoked";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          heir_email?: string;
          heir_user_id?: string | null;
          transfer_trigger?: "inactivity" | "manual" | "date";
          inactivity_months?: number;
          transfer_date?: string | null;
          status?: "pending" | "notified" | "transferred" | "revoked";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "designated_heirs_owner_id_fkey";
            columns: ["owner_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "designated_heirs_heir_user_id_fkey";
            columns: ["heir_user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { current_story_appearances: { Row: AppearanceRow; Relationships: [] } };
    Functions: { tp_ensure_profile: { Args: Record<never, never>; Returns: undefined } };
    Enums: {
      subscription_tier: "free" | "storyteller" | "family_legacy" | "legacy_forever";
      recording_status: "uploading" | "uploaded" | "transcribing" | "transcribed" | "failed";
      story_status: "generating" | "ready" | "failed";
      life_chapter: "childhood" | "youth" | "career" | "family" | "adventures" | "wisdom";
      visibility: "private" | "family" | "public";
      family_role: "owner" | "storyteller" | "listener" | "heir";
      transfer_trigger: "inactivity" | "manual" | "date";
      heir_status: "pending" | "notified" | "transferred" | "revoked";
    };
  };
};
