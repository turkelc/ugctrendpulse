export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      blog_posts: {
        Row: {
          content_en: string
          content_tr: string
          created_at: string
          description_en: string
          description_tr: string
          id: string
          published: boolean
          published_at: string
          slug: string
          title_en: string
          title_tr: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content_en?: string
          content_tr?: string
          created_at?: string
          description_en?: string
          description_tr?: string
          id?: string
          published?: boolean
          published_at?: string
          slug: string
          title_en?: string
          title_tr?: string
          updated_at?: string
        }
        Update: {
          content_en?: string
          content_tr?: string
          created_at?: string
          description_en?: string
          description_tr?: string
          id?: string
          published?: boolean
          published_at?: string
          slug?: string
          title_en?: string
          title_tr?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_subscribers: {
        Row: {
          country: string | null
          created_at: string
          email: string
          id: string
          language: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          email: string
          id?: string
          language?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          email?: string
          id?: string
          language?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: []
      }
      instagram_reels: {
        Row: {
          category: string | null
          clean_caption: string | null
          country: string
          hashtag_topic: string | null
          hashtags: string[] | null
          id: string
          image_url: string | null
          platform: string
          post_url: string | null
          scraped_at: string | null
          username: string | null
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          clean_caption?: string | null
          country?: string
          hashtag_topic?: string | null
          hashtags?: string[] | null
          id?: string
          image_url?: string | null
          platform?: string
          post_url?: string | null
          scraped_at?: string | null
          username?: string | null
          view_count?: number | null
        }
        Update: {
          category?: string | null
          clean_caption?: string | null
          country?: string
          hashtag_topic?: string | null
          hashtags?: string[] | null
          id?: string
          image_url?: string | null
          platform?: string
          post_url?: string | null
          scraped_at?: string | null
          username?: string | null
          view_count?: number | null
        }
        Relationships: []
      }
      instagram_reels_raw: {
        Row: {
          caption_text: string | null
          comment_count: number | null
          hashtags: Json | null
          id: string
          ig_play_count: number | null
          like_count: number | null
          query_category: string | null
          query_keyword: string | null
          query_lang: string | null
          reel_id: string
          scraped_at: string
          share_count: number | null
          taken_at: string | null
          thumbnail_url: string | null
          username: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          caption_text?: string | null
          comment_count?: number | null
          hashtags?: Json | null
          id?: string
          ig_play_count?: number | null
          like_count?: number | null
          query_category?: string | null
          query_keyword?: string | null
          query_lang?: string | null
          reel_id: string
          scraped_at?: string
          share_count?: number | null
          taken_at?: string | null
          thumbnail_url?: string | null
          username?: string | null
          video_url?: string | null
        }
        Update: {
          caption_text?: string | null
          comment_count?: number | null
          hashtags?: Json | null
          id?: string
          ig_play_count?: number | null
          like_count?: number | null
          query_category?: string | null
          query_keyword?: string | null
          query_lang?: string | null
          reel_id?: string
          scraped_at?: string
          share_count?: number | null
          taken_at?: string | null
          thumbnail_url?: string | null
          username?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      instagram_trends: {
        Row: {
          category: string | null
          country: string
          example_image_url: string | null
          example_post_url: string | null
          id: string
          keyword: string
          reel_count: number
          related_tags: Json | null
          score: number
          scraped_date: string
          total_views: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          country?: string
          example_image_url?: string | null
          example_post_url?: string | null
          id?: string
          keyword: string
          reel_count?: number
          related_tags?: Json | null
          score?: number
          scraped_date?: string
          total_views?: number
        }
        Update: {
          category?: string | null
          country?: string
          example_image_url?: string | null
          example_post_url?: string | null
          id?: string
          keyword?: string
          reel_count?: number
          related_tags?: Json | null
          score?: number
          scraped_date?: string
          total_views?: number
        }
        Relationships: []
      }
      pipeline_health: {
        Row: {
          check_name: string
          country_code: string | null
          created_at: string
          details: Json | null
          id: string
          platform: string | null
          run_date: string
          status: string
          threshold: number | null
          value: number | null
        }
        ComputedFields: never
        Insert: {
          check_name: string
          country_code?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          platform?: string | null
          run_date: string
          status: string
          threshold?: number | null
          value?: number | null
        }
        Update: {
          check_name?: string
          country_code?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          platform?: string | null
          run_date?: string
          status?: string
          threshold?: number | null
          value?: number | null
        }
        Relationships: []
      }
      platform_trends: {
        Row: {
          category: string | null
          country_code: string
          engagement_count: number | null
          fetch_date: string
          fetched_at: string
          id: string
          is_new: boolean | null
          period: number
          platform: string
          rank: number | null
          rank_diff: number | null
          related_tags: Json | null
          related_videos: Json | null
          source_url: string | null
          topic: string
          trending_histogram: Json | null
          video_count: number | null
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          country_code: string
          engagement_count?: number | null
          fetch_date?: string
          fetched_at?: string
          id?: string
          is_new?: boolean | null
          period: number
          platform: string
          rank?: number | null
          rank_diff?: number | null
          related_tags?: Json | null
          related_videos?: Json | null
          source_url?: string | null
          topic: string
          trending_histogram?: Json | null
          video_count?: number | null
          view_count?: number | null
        }
        Update: {
          category?: string | null
          country_code?: string
          engagement_count?: number | null
          fetch_date?: string
          fetched_at?: string
          id?: string
          is_new?: boolean | null
          period?: number
          platform?: string
          rank?: number | null
          rank_diff?: number | null
          related_tags?: Json | null
          related_videos?: Json | null
          source_url?: string | null
          topic?: string
          trending_histogram?: Json | null
          video_count?: number | null
          view_count?: number | null
        }
        Relationships: []
      }
      tiktok_trends: {
        Row: {
          country_code: string
          fetch_date: string
          fetched_at: string
          hashtag: string
          id: string
          industry_name: string | null
          is_new: boolean | null
          is_promoted: boolean | null
          period: number
          rank: number | null
          rank_diff: number | null
          related_creators: Json | null
          tiktok_url: string | null
          top_videos: Json | null
          trending_histogram: Json | null
          video_count: number | null
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          country_code: string
          fetch_date?: string
          fetched_at?: string
          hashtag: string
          id?: string
          industry_name?: string | null
          is_new?: boolean | null
          is_promoted?: boolean | null
          period: number
          rank?: number | null
          rank_diff?: number | null
          related_creators?: Json | null
          tiktok_url?: string | null
          top_videos?: Json | null
          trending_histogram?: Json | null
          video_count?: number | null
          view_count?: number | null
        }
        Update: {
          country_code?: string
          fetch_date?: string
          fetched_at?: string
          hashtag?: string
          id?: string
          industry_name?: string | null
          is_new?: boolean | null
          is_promoted?: boolean | null
          period?: number
          rank?: number | null
          rank_diff?: number | null
          related_creators?: Json | null
          tiktok_url?: string | null
          top_videos?: Json | null
          trending_histogram?: Json | null
          video_count?: number | null
          view_count?: number | null
        }
        Relationships: []
      }
      topic_categories: {
        Row: {
          category: string
          created_at: string
          id: string
          source: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          source?: string
          topic: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          source?: string
          topic?: string
        }
        Relationships: []
      }
      topic_insight_attempts: {
        Row: {
          attempted_on: string
          outcome: string
          topic_key: string
        }
        ComputedFields: never
        Insert: {
          attempted_on?: string
          outcome: string
          topic_key: string
        }
        Update: {
          attempted_on?: string
          outcome?: string
          topic_key?: string
        }
        Relationships: []
      }
      topic_insights: {
        Row: {
          country_code: string
          date: string
          generated_at: string
          id: string
          platform: string
          reason_en: string | null
          reason_tr: string | null
          source_urls: string[] | null
          topic: string
          trend_state: string | null
        }
        ComputedFields: never
        Insert: {
          country_code: string
          date: string
          generated_at?: string
          id?: string
          platform: string
          reason_en?: string | null
          reason_tr?: string | null
          source_urls?: string[] | null
          topic: string
          trend_state?: string | null
        }
        Update: {
          country_code?: string
          date?: string
          generated_at?: string
          id?: string
          platform?: string
          reason_en?: string | null
          reason_tr?: string | null
          source_urls?: string[] | null
          topic?: string
          trend_state?: string | null
        }
        Relationships: []
      }
      trending_hashtags: {
        Row: {
          category: string | null
          hashtag: string
          id: string
          reel_count: number | null
          scraped_date: string | null
          total_views: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          hashtag: string
          id?: string
          reel_count?: number | null
          scraped_date?: string | null
          total_views?: number | null
        }
        Update: {
          category?: string | null
          hashtag?: string
          id?: string
          reel_count?: number | null
          scraped_date?: string | null
          total_views?: number | null
        }
        Relationships: []
      }
      youtube_trends_enriched: {
        Row: {
          category_id: string | null
          channel_id: string | null
          channel_title: string | null
          comment_count: number | null
          country_code: string
          description: string | null
          fetch_date: string
          fetched_at: string
          id: string
          like_count: number | null
          published_at: string | null
          source: string | null
          tags: Json | null
          thumbnail_url: string | null
          title: string
          video_id: string
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          channel_id?: string | null
          channel_title?: string | null
          comment_count?: number | null
          country_code: string
          description?: string | null
          fetch_date?: string
          fetched_at?: string
          id?: string
          like_count?: number | null
          published_at?: string | null
          source?: string | null
          tags?: Json | null
          thumbnail_url?: string | null
          title: string
          video_id: string
          view_count?: number | null
        }
        Update: {
          category_id?: string | null
          channel_id?: string | null
          channel_title?: string | null
          comment_count?: number | null
          country_code?: string
          description?: string | null
          fetch_date?: string
          fetched_at?: string
          id?: string
          like_count?: number | null
          published_at?: string | null
          source?: string | null
          tags?: Json | null
          thumbnail_url?: string | null
          title?: string
          video_id?: string
          view_count?: number | null
        }
        Relationships: []
      }
      youtube_trends_raw: {
        Row: {
          category_id: string | null
          channel_id: string | null
          channel_title: string | null
          comment_count: number | null
          country_code: string
          description: string | null
          fetch_date: string
          fetched_at: string
          id: string
          like_count: number | null
          published_at: string | null
          source: string | null
          tags: Json | null
          thumbnail_url: string | null
          title: string
          video_id: string
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          channel_id?: string | null
          channel_title?: string | null
          comment_count?: number | null
          country_code: string
          description?: string | null
          fetch_date?: string
          fetched_at?: string
          id?: string
          like_count?: number | null
          published_at?: string | null
          source?: string | null
          tags?: Json | null
          thumbnail_url?: string | null
          title: string
          video_id: string
          view_count?: number | null
        }
        Update: {
          category_id?: string | null
          channel_id?: string | null
          channel_title?: string | null
          comment_count?: number | null
          country_code?: string
          description?: string | null
          fetch_date?: string
          fetched_at?: string
          id?: string
          like_count?: number | null
          published_at?: string | null
          source?: string | null
          tags?: Json | null
          thumbnail_url?: string | null
          title?: string
          video_id?: string
          view_count?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_cron_secret: { Args: Record<PropertyKey, never>; Returns: string }
      to_date_immutable: { Args: { ts: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
