
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admin_access_grants": {
                  Row: {
                    "admin_id": string,"approved_by": string | null,"created_at": string,"expires_at": string,"id": string,"organization_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id": string,"approved_by"?: string | null,"created_at"?: string,"expires_at": string,"id"?: string,"organization_id": string,"reason": string
                  }
                  Update: {
                    "admin_id"?: string,"approved_by"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"organization_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_access_grants_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": number,"metadata": NonNullable<Json>,"organization_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: never,"metadata"?: NonNullable<Json>,"organization_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"organization_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_group_members": {
                  Row: {
                    "client_id": string,"group_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"group_id": string,"organization_id": string
                  }
                  Update: {
                    "client_id"?: string,"group_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_group_members_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "client_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_group_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_groups": {
                  Row: {
                    "color": string | null,"created_at": string,"id": string,"name": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"name": string,"organization_id": string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_notes": {
                  Row: {
                    "author_id": string | null,"body": string,"client_id": string,"created_at": string,"id": string,"organization_id": string,"pinned": boolean,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"client_id": string,"created_at"?: string,"id"?: string,"organization_id": string,"pinned"?: boolean,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"pinned"?: boolean,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_notes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_notes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "archived_at": string | null,"avatar_path": string | null,"client_number": number,"coaching_end": string | null,"coaching_start": string | null,"created_at": string,"created_by": string | null,"custom_fields": NonNullable<Json>,"email": string | null,"first_name": string,"follow_up_at": string | null,"goals": string | null,"id": string,"is_demo": boolean,"last_activity_at": string | null,"last_name": string,"organization_id": string,"package_id": string | null,"phone": string | null,"status": Database["public"]['Enums']["client_status"],"tags": (string)[],"training_experience": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"avatar_path"?: string | null,"client_number"?: number,"coaching_end"?: string | null,"coaching_start"?: string | null,"created_at"?: string,"created_by"?: string | null,"custom_fields"?: NonNullable<Json>,"email"?: string | null,"first_name": string,"follow_up_at"?: string | null,"goals"?: string | null,"id"?: string,"is_demo"?: boolean,"last_activity_at"?: string | null,"last_name"?: string,"organization_id": string,"package_id"?: string | null,"phone"?: string | null,"status"?: Database["public"]['Enums']["client_status"],"tags"?: (string)[],"training_experience"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"avatar_path"?: string | null,"client_number"?: number,"coaching_end"?: string | null,"coaching_start"?: string | null,"created_at"?: string,"created_by"?: string | null,"custom_fields"?: NonNullable<Json>,"email"?: string | null,"first_name"?: string,"follow_up_at"?: string | null,"goals"?: string | null,"id"?: string,"is_demo"?: boolean,"last_activity_at"?: string | null,"last_name"?: string,"organization_id"?: string,"package_id"?: string | null,"phone"?: string | null,"status"?: Database["public"]['Enums']["client_status"],"tags"?: (string)[],"training_experience"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_client_assignments": {
                  Row: {
                    "client_id": string,"created_at": string,"id": string,"is_primary": boolean,"member_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"member_id": string,"organization_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"member_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_client_assignments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_client_assignments_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_client_assignments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"consent_documents": {
                  Row: {
                    "body_md": string,"created_at": string,"id": string,"is_draft_legal": boolean,"kind": string,"organization_id": string | null,"published_at": string | null,"title": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body_md": string,"created_at"?: string,"id"?: string,"is_draft_legal"?: boolean,"kind": string,"organization_id"?: string | null,"published_at"?: string | null,"title": string,"version": number
                  }
                  Update: {
                    "body_md"?: string,"created_at"?: string,"id"?: string,"is_draft_legal"?: boolean,"kind"?: string,"organization_id"?: string | null,"published_at"?: string | null,"title"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "consent_documents_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"consent_records": {
                  Row: {
                    "consent_document_id": string,"granted": boolean,"granted_at": string,"id": string,"organization_id": string | null,"source": string,"user_id": string,"withdrawn_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_document_id": string,"granted": boolean,"granted_at"?: string,"id"?: string,"organization_id"?: string | null,"source"?: string,"user_id": string,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "consent_document_id"?: string,"granted"?: boolean,"granted_at"?: string,"id"?: string,"organization_id"?: string | null,"source"?: string,"user_id"?: string,"withdrawn_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consent_records_consent_document_id_fkey"
      columns: ["consent_document_id"]
isOneToOne: false
      referencedRelation: "consent_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consent_records_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"custom_field_definitions": {
                  Row: {
                    "entity": string,"field_type": string,"id": string,"key": string,"label": string,"options": (string)[],"organization_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "entity"?: string,"field_type": string,"id"?: string,"key": string,"label": string,"options"?: (string)[],"organization_id": string,"sort_order"?: number
                  }
                  Update: {
                    "entity"?: string,"field_type"?: string,"id"?: string,"key"?: string,"label"?: string,"options"?: (string)[],"organization_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "custom_field_definitions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"feature_flags": {
                  Row: {
                    "description": string,"enabled": boolean,"key": string,"rollout": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string,"enabled"?: boolean,"key": string,"rollout"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "description"?: string,"enabled"?: boolean,"key"?: string,"rollout"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"client_id": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"organization_id": string,"reminder_sent_at": string | null,"revoked_at": string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"client_id"?: string | null,"created_at"?: string,"email": string,"expires_at": string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"reminder_sent_at"?: string | null,"revoked_at"?: string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"client_id"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"reminder_sent_at"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["org_role"],"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"member_permission_overrides": {
                  Row: {
                    "created_at": string,"granted": boolean,"member_id": string,"organization_id": string,"permission_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted": boolean,"member_id": string,"organization_id": string,"permission_key": string
                  }
                  Update: {
                    "created_at"?: string,"granted"?: boolean,"member_id"?: string,"organization_id"?: string,"permission_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_permission_overrides_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_permission_overrides_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_permission_overrides_permission_key_fkey"
      columns: ["permission_key"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["member_status"],"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"title"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_members_profile_fk"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "accent_color": string | null,"address_line1": string | null,"city": string | null,"country": string | null,"created_at": string,"created_by": string | null,"currency": string,"focus_areas": (string)[],"id": string,"is_demo": boolean,"legal_name": string | null,"locale": string,"logo_path": string | null,"name": string,"onboarding_completed_at": string | null,"onboarding_progress": NonNullable<Json>,"postal_code": string | null,"slug": string,"status": Database["public"]['Enums']["org_status"],"timezone": string,"updated_at": string,"vat_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_color"?: string | null,"address_line1"?: string | null,"city"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"focus_areas"?: (string)[],"id"?: string,"is_demo"?: boolean,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name": string,"onboarding_completed_at"?: string | null,"onboarding_progress"?: NonNullable<Json>,"postal_code"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["org_status"],"timezone"?: string,"updated_at"?: string,"vat_id"?: string | null
                  }
                  Update: {
                    "accent_color"?: string | null,"address_line1"?: string | null,"city"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"focus_areas"?: (string)[],"id"?: string,"is_demo"?: boolean,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name"?: string,"onboarding_completed_at"?: string | null,"onboarding_progress"?: NonNullable<Json>,"postal_code"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["org_status"],"timezone"?: string,"updated_at"?: string,"vat_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"permissions": {
                  Row: {
                    "description_de": string,"description_en": string,"key": string,"module": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description_de": string,"description_en": string,"key": string,"module": string
                  }
                  Update: {
                    "description_de"?: string,"description_en"?: string,"key"?: string,"module"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"privacy_requests": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"id": string,"kind": string,"note": string | null,"organization_id": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"note"?: string | null,"organization_id"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"note"?: string | null,"organization_id"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "privacy_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "account_locked_at": string | null,"avatar_path": string | null,"created_at": string,"display_name": string | null,"full_name": string,"id": string,"is_adult_confirmed": boolean,"locale": string,"theme": string,"timezone": string,"unit_system": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_locked_at"?: string | null,"avatar_path"?: string | null,"created_at"?: string,"display_name"?: string | null,"full_name"?: string,"id": string,"is_adult_confirmed"?: boolean,"locale"?: string,"theme"?: string,"timezone"?: string,"unit_system"?: string,"updated_at"?: string
                  }
                  Update: {
                    "account_locked_at"?: string | null,"avatar_path"?: string | null,"created_at"?: string,"display_name"?: string | null,"full_name"?: string,"id"?: string,"is_adult_confirmed"?: boolean,"locale"?: string,"theme"?: string,"timezone"?: string,"unit_system"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_key": string,"role": Database["public"]['Enums']["org_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_key": string,"role": Database["public"]['Enums']["org_role"]
                  }
                  Update: {
                    "permission_key"?: string,"role"?: Database["public"]['Enums']["org_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_key_fkey"
      columns: ["permission_key"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    }
                  ]
                },"system_settings": {
                  Row: {
                    "key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"tasks": {
                  Row: {
                    "assignee_user_id": string | null,"audience": string,"client_id": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_at": string | null,"id": string,"organization_id": string,"priority": string,"source_id": string | null,"source_type": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_user_id"?: string | null,"audience"?: string,"client_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_at"?: string | null,"id"?: string,"organization_id": string,"priority"?: string,"source_id"?: string | null,"source_type"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assignee_user_id"?: string | null,"audience"?: string,"client_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_at"?: string | null,"id"?: string,"organization_id"?: string,"priority"?: string,"source_id"?: string | null,"source_type"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_confirm_adult"?: boolean,"p_token": string }; Returns: string
                           },
"coach_dashboard_stats":
{ Args: { "p_org": string }; Returns: Json
                           },
"create_organization":
{ Args: { "p_focus"?: (string)[],"p_locale"?: string,"p_name": string,"p_slug": string,"p_timezone"?: string }; Returns: string
                           },
"is_slug_available":
{ Args: { "p_slug": string }; Returns: boolean
                           },
"log_event":
{ Args: { "p_action": string,"p_entity_id"?: string,"p_entity_type": string,"p_metadata"?: Json,"p_org": string }; Returns: undefined
                           },
"my_permissions":
{ Args: { "p_org": string }; Returns: (string)[]
                           },
"peek_invitation":
{ Args: { "p_token": string }; Returns: {
              "expired": boolean,"organization_name": string,"role": Database["public"]['Enums']["org_role"],"used": boolean
            }[]
                           }
          }
          Enums: {
            "client_status": "prospect"|"invited"|"onboarding"|"active"|"paused"|"cancelled"|"completed"|"archived","member_status": "invited"|"active"|"suspended"|"removed","org_role": "owner"|"coach"|"assistant_coach"|"staff"|"nutrition_coach"|"client"|"prospect","org_status": "active"|"suspended"|"deleted"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "client_status": ["prospect", "invited", "onboarding", "active", "paused", "cancelled", "completed", "archived"],"member_status": ["invited", "active", "suspended", "removed"],"org_role": ["owner", "coach", "assistant_coach", "staff", "nutrition_coach", "client", "prospect"],"org_status": ["active", "suspended", "deleted"]
          }
        }
} as const
