
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "items": {
                  Row: {
                    "archived_at": string | null,"category": string,"color_hex": (string)[],"colors": (string)[],"created_at": string,"fabric": string | null,"favorite": boolean,"formality": number,"id": string,"is_demo": boolean,"last_worn_on": string | null,"lent_to": string | null,"name": string | null,"occasion_tags": (string)[],"pattern": string | null,"photo_path": string | null,"status": string,"style_family": string,"subcategory": string,"thumb_path": string | null,"updated_at": string,"user_id": string,"warmth": number,"wear_count": number,"wears_before_wash": number,"wears_since_wash": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"category": string,"color_hex"?: (string)[],"colors"?: (string)[],"created_at"?: string,"fabric"?: string | null,"favorite"?: boolean,"formality"?: number,"id"?: string,"is_demo"?: boolean,"last_worn_on"?: string | null,"lent_to"?: string | null,"name"?: string | null,"occasion_tags"?: (string)[],"pattern"?: string | null,"photo_path"?: string | null,"status"?: string,"style_family"?: string,"subcategory": string,"thumb_path"?: string | null,"updated_at"?: string,"user_id"?: string,"warmth"?: number,"wear_count"?: number,"wears_before_wash"?: number,"wears_since_wash"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"category"?: string,"color_hex"?: (string)[],"colors"?: (string)[],"created_at"?: string,"fabric"?: string | null,"favorite"?: boolean,"formality"?: number,"id"?: string,"is_demo"?: boolean,"last_worn_on"?: string | null,"lent_to"?: string | null,"name"?: string | null,"occasion_tags"?: (string)[],"pattern"?: string | null,"photo_path"?: string | null,"status"?: string,"style_family"?: string,"subcategory"?: string,"thumb_path"?: string | null,"updated_at"?: string,"user_id"?: string,"warmth"?: number,"wear_count"?: number,"wears_before_wash"?: number,"wears_since_wash"?: number
                  }
                  Relationships: [
                    
                  ]
                },"outfit_items": {
                  Row: {
                    "item_id": string,"outfit_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": string,"outfit_id": string,"role": string,"user_id"?: string
                  }
                  Update: {
                    "item_id"?: string,"outfit_id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "outfit_items_item_fk"
      columns: ["item_id","user_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "outfit_items_outfit_fk"
      columns: ["outfit_id","user_id"]
isOneToOne: false
      referencedRelation: "outfits"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"outfits": {
                  Row: {
                    "created_at": string,"id": string,"name": string | null,"occasion": string | null,"source": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name"?: string | null,"occasion"?: string | null,"source": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string | null,"occasion"?: string | null,"source"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"planned_events": {
                  Row: {
                    "created_at": string,"event_date": string,"id": string,"note": string | null,"occasion": string,"outfit_id": string | null,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_date": string,"id"?: string,"note"?: string | null,"occasion": string,"outfit_id"?: string | null,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"event_date"?: string,"id"?: string,"note"?: string | null,"occasion"?: string,"outfit_id"?: string | null,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "planned_events_outfit_fk"
      columns: ["outfit_id","user_id"]
isOneToOne: false
      referencedRelation: "outfits"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "city": string | null,"created_at": string,"default_occasion": string,"display_name": string | null,"id": string,"lat": number | null,"lon": number | null,"style_prefs": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"created_at"?: string,"default_occasion"?: string,"display_name"?: string | null,"id": string,"lat"?: number | null,"lon"?: number | null,"style_prefs"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "city"?: string | null,"created_at"?: string,"default_occasion"?: string,"display_name"?: string | null,"id"?: string,"lat"?: number | null,"lon"?: number | null,"style_prefs"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"suggestion_events": {
                  Row: {
                    "acted_at": string | null,"action": string,"created_at": string,"engine_version": string,"features": NonNullable<Json>,"id": string,"item_ids": (string)[],"occasion": string,"rank": number,"request_id": string,"score": number,"source": string,"target_date": string,"user_id": string,"weather": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "acted_at"?: string | null,"action"?: string,"created_at"?: string,"engine_version": string,"features"?: NonNullable<Json>,"id"?: string,"item_ids": (string)[],"occasion": string,"rank": number,"request_id": string,"score": number,"source": string,"target_date": string,"user_id"?: string,"weather"?: Json | null
                  }
                  Update: {
                    "acted_at"?: string | null,"action"?: string,"created_at"?: string,"engine_version"?: string,"features"?: NonNullable<Json>,"id"?: string,"item_ids"?: (string)[],"occasion"?: string,"rank"?: number,"request_id"?: string,"score"?: number,"source"?: string,"target_date"?: string,"user_id"?: string,"weather"?: Json | null
                  }
                  Relationships: [
                    
                  ]
                },"wear_log_items": {
                  Row: {
                    "item_id": string,"user_id": string,"wear_log_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": string,"user_id"?: string,"wear_log_id": string
                  }
                  Update: {
                    "item_id"?: string,"user_id"?: string,"wear_log_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wear_log_items_item_fk"
      columns: ["item_id","user_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "wear_log_items_log_fk"
      columns: ["wear_log_id","user_id"]
isOneToOne: false
      referencedRelation: "wear_logs"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"wear_logs": {
                  Row: {
                    "created_at": string,"id": string,"note": string | null,"occasion": string | null,"outfit_id": string | null,"user_id": string,"worn_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"occasion"?: string | null,"outfit_id"?: string | null,"user_id"?: string,"worn_on": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"occasion"?: string | null,"outfit_id"?: string | null,"user_id"?: string,"worn_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wear_logs_outfit_fk"
      columns: ["outfit_id","user_id"]
isOneToOne: false
      referencedRelation: "outfits"
      referencedColumns: ["id","user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "delete_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_plan":
{ Args: { "p_event_id": string }; Returns: undefined
                           },
"log_wear":
{ Args: { "p_item_ids": (string)[],"p_note"?: string,"p_occasion"?: string,"p_outfit_id"?: string,"p_worn_on": string }; Returns: {
              "due_for_wash": (string)[],"wear_log_id": string
            }[]
                           },
"save_plan":
{ Args: { "p_event_date": string,"p_item_ids": (string)[],"p_occasion": string,"p_title"?: string }; Returns: string
                           },
"unlog_wear":
{ Args: { "p_wear_log_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
