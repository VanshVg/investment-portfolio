export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          id: boolean
          updated_at: string
          updated_by: string | null
          whatsapp_mode: Database["public"]["Enums"]["whatsapp_mode"]
        }
        Insert: {
          id?: boolean
          updated_at?: string
          updated_by?: string | null
          whatsapp_mode?: Database["public"]["Enums"]["whatsapp_mode"]
        }
        Update: {
          id?: boolean
          updated_at?: string
          updated_by?: string | null
          whatsapp_mode?: Database["public"]["Enums"]["whatsapp_mode"]
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consent_events: {
        Row: {
          event: Database["public"]["Enums"]["consent_event"]
          id: string
          member_id: string
          mobile: string | null
          recorded_at: string
          recorded_by: string | null
          source: Database["public"]["Enums"]["consent_source"]
        }
        Insert: {
          event: Database["public"]["Enums"]["consent_event"]
          id?: string
          member_id: string
          mobile?: string | null
          recorded_at?: string
          recorded_by?: string | null
          source?: Database["public"]["Enums"]["consent_source"]
        }
        Update: {
          event?: Database["public"]["Enums"]["consent_event"]
          id?: string
          member_id?: string
          mobile?: string | null
          recorded_at?: string
          recorded_by?: string | null
          source?: Database["public"]["Enums"]["consent_source"]
        }
        Relationships: [
          {
            foreignKeyName: "consent_events_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consent_events_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      due_instances: {
        Row: {
          amount_due: number | null
          created_at: string
          due_date: string
          holding_id: string
          id: string
          note: string | null
          off_schedule: boolean
          paid_on: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
        }
        Insert: {
          amount_due?: number | null
          created_at?: string
          due_date: string
          holding_id: string
          id?: string
          note?: string | null
          off_schedule?: boolean
          paid_on?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Update: {
          amount_due?: number | null
          created_at?: string
          due_date?: string
          holding_id?: string
          id?: string
          note?: string | null
          off_schedule?: boolean
          paid_on?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "due_instances_holding_id_fkey"
            columns: ["holding_id"]
            isOneToOne: false
            referencedRelation: "holdings"
            referencedColumns: ["id"]
          },
        ]
      }
      families: {
        Row: {
          address: string | null
          assumed_cagr: number
          created_at: string
          deleted_at: string | null
          goal_horizon_years: number
          head_mobile: string | null
          head_name: string | null
          id: string
          name: string
          notes: string | null
          owner_advisor_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          assumed_cagr?: number
          created_at?: string
          deleted_at?: string | null
          goal_horizon_years?: number
          head_mobile?: string | null
          head_name?: string | null
          id?: string
          name: string
          notes?: string | null
          owner_advisor_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          assumed_cagr?: number
          created_at?: string
          deleted_at?: string | null
          goal_horizon_years?: number
          head_mobile?: string | null
          head_name?: string | null
          id?: string
          name?: string
          notes?: string | null
          owner_advisor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "families_owner_advisor_id_fkey"
            columns: ["owner_advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_members: {
        Row: {
          created_at: string
          date_of_birth: string | null
          deleted_at: string | null
          family_id: string
          id: string
          mobile: string | null
          name: string
          relation: Database["public"]["Enums"]["member_relation"]
          updated_at: string
          whatsapp_consent: boolean
          whatsapp_consent_at: string | null
        }
        Insert: {
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          family_id: string
          id?: string
          mobile?: string | null
          name: string
          relation?: Database["public"]["Enums"]["member_relation"]
          updated_at?: string
          whatsapp_consent?: boolean
          whatsapp_consent_at?: string | null
        }
        Update: {
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          family_id?: string
          id?: string
          mobile?: string | null
          name?: string
          relation?: Database["public"]["Enums"]["member_relation"]
          updated_at?: string
          whatsapp_consent?: boolean
          whatsapp_consent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "family_members_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      holding_covered_members: {
        Row: {
          amount: number | null
          created_at: string
          family_id: string
          holding_id: string
          id: string
          member_id: string
          position: number
          updated_at: string
        }
        Insert: {
          amount?: number | null
          created_at?: string
          family_id: string
          holding_id: string
          id?: string
          member_id: string
          position: number
          updated_at?: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          family_id?: string
          holding_id?: string
          id?: string
          member_id?: string
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "holding_covered_members_holding_fkey"
            columns: ["family_id", "holding_id"]
            isOneToOne: false
            referencedRelation: "holdings"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "holding_covered_members_member_fkey"
            columns: ["family_id", "member_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      holdings: {
        Row: {
          anchor_due_date: string | null
          category: Database["public"]["Enums"]["holding_category"]
          created_at: string
          deleted_at: string | null
          details: Json
          due_frequency: Database["public"]["Enums"]["due_frequency"]
          family_id: string
          id: string
          institution: string | null
          label: string
          managed_by: Database["public"]["Enums"]["managed_by"]
          member_id: string | null
          next_due_date: string | null
          periodic_amount: number | null
          principal_amount: number | null
          reminders_enabled: boolean
          updated_at: string
        }
        Insert: {
          anchor_due_date?: string | null
          category: Database["public"]["Enums"]["holding_category"]
          created_at?: string
          deleted_at?: string | null
          details?: Json
          due_frequency?: Database["public"]["Enums"]["due_frequency"]
          family_id: string
          id?: string
          institution?: string | null
          label: string
          managed_by?: Database["public"]["Enums"]["managed_by"]
          member_id?: string | null
          next_due_date?: string | null
          periodic_amount?: number | null
          principal_amount?: number | null
          reminders_enabled?: boolean
          updated_at?: string
        }
        Update: {
          anchor_due_date?: string | null
          category?: Database["public"]["Enums"]["holding_category"]
          created_at?: string
          deleted_at?: string | null
          details?: Json
          due_frequency?: Database["public"]["Enums"]["due_frequency"]
          family_id?: string
          id?: string
          institution?: string | null
          label?: string
          managed_by?: Database["public"]["Enums"]["managed_by"]
          member_id?: string | null
          next_due_date?: string | null
          periodic_amount?: number | null
          principal_amount?: number | null
          reminders_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "holdings_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "holdings_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_links: {
        Row: {
          created_at: string
          id: string
          title: string
          topic: string
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          title: string
          topic: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          topic?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          mobile: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          full_name: string
          id: string
          mobile?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          mobile?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      reminder_log: {
        Row: {
          attempts: number
          channel: Database["public"]["Enums"]["reminder_channel"]
          claimed_at: string | null
          created_at: string
          days_before: number
          delivered_at: string | null
          due_instance_id: string
          error: string | null
          id: string
          provider_message_id: string | null
          read_at: string | null
          recipient_mobile: string
          recipient_type: Database["public"]["Enums"]["reminder_recipient_type"]
          sent_at: string | null
          skip_reason: string | null
          status: Database["public"]["Enums"]["reminder_status"]
          summary_message_id: string | null
          test_sent_at: string | null
        }
        Insert: {
          attempts?: number
          channel?: Database["public"]["Enums"]["reminder_channel"]
          claimed_at?: string | null
          created_at?: string
          days_before: number
          delivered_at?: string | null
          due_instance_id: string
          error?: string | null
          id?: string
          provider_message_id?: string | null
          read_at?: string | null
          recipient_mobile: string
          recipient_type: Database["public"]["Enums"]["reminder_recipient_type"]
          sent_at?: string | null
          skip_reason?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
          summary_message_id?: string | null
          test_sent_at?: string | null
        }
        Update: {
          attempts?: number
          channel?: Database["public"]["Enums"]["reminder_channel"]
          claimed_at?: string | null
          created_at?: string
          days_before?: number
          delivered_at?: string | null
          due_instance_id?: string
          error?: string | null
          id?: string
          provider_message_id?: string | null
          read_at?: string | null
          recipient_mobile?: string
          recipient_type?: Database["public"]["Enums"]["reminder_recipient_type"]
          sent_at?: string | null
          skip_reason?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
          summary_message_id?: string | null
          test_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reminder_log_due_instance_id_fkey"
            columns: ["due_instance_id"]
            isOneToOne: false
            referencedRelation: "due_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_rules: {
        Row: {
          category: Database["public"]["Enums"]["holding_category"] | null
          channel: Database["public"]["Enums"]["reminder_channel"]
          created_at: string
          days_before: number[]
          holding_id: string | null
          id: string
          is_active: boolean
          updated_at: string
        }
        Insert: {
          category?: Database["public"]["Enums"]["holding_category"] | null
          channel?: Database["public"]["Enums"]["reminder_channel"]
          created_at?: string
          days_before: number[]
          holding_id?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["holding_category"] | null
          channel?: Database["public"]["Enums"]["reminder_channel"]
          created_at?: string
          days_before?: number[]
          holding_id?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_rules_holding_id_fkey"
            columns: ["holding_id"]
            isOneToOne: false
            referencedRelation: "holdings"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_inbound: {
        Row: {
          body: string
          from_mobile: string
          handled_at: string | null
          handled_by: string | null
          id: string
          member_ids: string[]
          opt_out: boolean
          provider_message_id: string
          received_at: string
        }
        Insert: {
          body: string
          from_mobile: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          member_ids?: string[]
          opt_out?: boolean
          provider_message_id: string
          received_at?: string
        }
        Update: {
          body?: string
          from_mobile?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          member_ids?: string[]
          opt_out?: boolean
          provider_message_id?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_inbound_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_admin: { Args: never; Returns: boolean }
      replace_holding_covered_members: {
        Args: { p_holding_id: string; p_rows: Json }
        Returns: number
      }
      withdraw_consent_by_reply: {
        Args: { p_mobile: string }
        Returns: string[]
      }
    }
    Enums: {
      consent_event: "given" | "withdrawn" | "mobile_changed"
      consent_source: "advisor" | "client_reply"
      due_frequency:
        | "annual"
        | "half_yearly"
        | "quarterly"
        | "monthly"
        | "one_time"
      holding_category:
        | "life_insurance"
        | "general_insurance"
        | "mutual_fund"
        | "fixed_income"
        | "demat"
      managed_by: "self" | "external"
      member_relation:
        | "self"
        | "spouse"
        | "son"
        | "daughter"
        | "father"
        | "mother"
        | "brother"
        | "sister"
        | "grandfather"
        | "grandmother"
        | "grandson"
        | "granddaughter"
        | "father_in_law"
        | "mother_in_law"
        | "brother_in_law"
        | "sister_in_law"
        | "son_in_law"
        | "daughter_in_law"
        | "other"
      payment_status: "paid" | "unpaid" | "unknown"
      reminder_channel: "whatsapp"
      reminder_recipient_type: "advisor" | "client"
      reminder_status:
        | "pending"
        | "sent"
        | "failed"
        | "skipped"
        | "sending"
        | "delivered"
        | "read"
      user_role: "admin" | "staff" | "client"
      whatsapp_mode: "off" | "test" | "live"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      consent_event: ["given", "withdrawn", "mobile_changed"],
      consent_source: ["advisor", "client_reply"],
      due_frequency: [
        "annual",
        "half_yearly",
        "quarterly",
        "monthly",
        "one_time",
      ],
      holding_category: [
        "life_insurance",
        "general_insurance",
        "mutual_fund",
        "fixed_income",
        "demat",
      ],
      managed_by: ["self", "external"],
      member_relation: [
        "self",
        "spouse",
        "son",
        "daughter",
        "father",
        "mother",
        "brother",
        "sister",
        "grandfather",
        "grandmother",
        "grandson",
        "granddaughter",
        "father_in_law",
        "mother_in_law",
        "brother_in_law",
        "sister_in_law",
        "son_in_law",
        "daughter_in_law",
        "other",
      ],
      payment_status: ["paid", "unpaid", "unknown"],
      reminder_channel: ["whatsapp"],
      reminder_recipient_type: ["advisor", "client"],
      reminder_status: [
        "pending",
        "sent",
        "failed",
        "skipped",
        "sending",
        "delivered",
        "read",
      ],
      user_role: ["admin", "staff", "client"],
      whatsapp_mode: ["off", "test", "live"],
    },
  },
} as const

