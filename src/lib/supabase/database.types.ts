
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
            "ab_experiments": {
                  Row: {
                    "active": boolean,"created_at": string,"ended_at": string | null,"key": string,"name": string,"started_at": string | null,"variant_b": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"ended_at"?: string | null,"key": string,"name": string,"started_at"?: string | null,"variant_b": NonNullable<Json>
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"ended_at"?: string | null,"key"?: string,"name"?: string,"started_at"?: string | null,"variant_b"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"ab_stats": {
                  Row: {
                    "clicks": number,"day": string,"experiment_key": string,"variant": string,"views": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clicks"?: number,"day": string,"experiment_key": string,"variant": string,"views"?: number
                  }
                  Update: {
                    "clicks"?: number,"day"?: string,"experiment_key"?: string,"variant"?: string,"views"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ab_stats_experiment_key_fkey"
      columns: ["experiment_key"]
isOneToOne: false
      referencedRelation: "ab_experiments"
      referencedColumns: ["key"]
    }
                  ]
                },"achievement_definitions": {
                  Row: {
                    "key": string,"metric": string,"sort_order": number,"threshold": number,"tier": number
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"metric": string,"sort_order": number,"threshold": number,"tier": number
                  }
                  Update: {
                    "key"?: string,"metric"?: string,"sort_order"?: number,"threshold"?: number,"tier"?: number
                  }
                  Relationships: [
                    
                  ]
                },"activities": {
                  Row: {
                    "activity_type": string,"avg_heart_rate": number | null,"best_efforts": Json | null,"client_id": string,"coach_note": string | null,"created_at": string,"created_by": string | null,"custom_type": string | null,"distance_km": number | null,"duration_min": number | null,"duration_s": number | null,"elevation_gain_m": number | null,"external_id": string | null,"id": string,"max_heart_rate": number | null,"notes": string | null,"organization_id": string,"performed_on": string | null,"plan_session": string | null,"planned_by": string | null,"planned_date": string | null,"rpe": number | null,"run_kind": string | null,"running_plan_id": string | null,"source": string,"status": string,"steps": number | null,"target_distance_km": number | null,"target_duration_min": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_type": string,"avg_heart_rate"?: number | null,"best_efforts"?: Json | null,"client_id": string,"coach_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"custom_type"?: string | null,"distance_km"?: number | null,"duration_min"?: number | null,"duration_s"?: number | null,"elevation_gain_m"?: number | null,"external_id"?: string | null,"id": string,"max_heart_rate"?: number | null,"notes"?: string | null,"organization_id": string,"performed_on"?: string | null,"plan_session"?: string | null,"planned_by"?: string | null,"planned_date"?: string | null,"rpe"?: number | null,"run_kind"?: string | null,"running_plan_id"?: string | null,"source"?: string,"status"?: string,"steps"?: number | null,"target_distance_km"?: number | null,"target_duration_min"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "activity_type"?: string,"avg_heart_rate"?: number | null,"best_efforts"?: Json | null,"client_id"?: string,"coach_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"custom_type"?: string | null,"distance_km"?: number | null,"duration_min"?: number | null,"duration_s"?: number | null,"elevation_gain_m"?: number | null,"external_id"?: string | null,"id"?: string,"max_heart_rate"?: number | null,"notes"?: string | null,"organization_id"?: string,"performed_on"?: string | null,"plan_session"?: string | null,"planned_by"?: string | null,"planned_date"?: string | null,"rpe"?: number | null,"run_kind"?: string | null,"running_plan_id"?: string | null,"source"?: string,"status"?: string,"steps"?: number | null,"target_distance_km"?: number | null,"target_duration_min"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activities_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activities_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activities_running_plan_id_fkey"
      columns: ["running_plan_id"]
isOneToOne: false
      referencedRelation: "running_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"activity_tracks": {
                  Row: {
                    "activity_id": string,"client_id": string,"created_at": string,"organization_id": string,"privacy_trim_m": number,"profile": Json | null,"splits": Json | null,"track": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_id": string,"client_id": string,"created_at"?: string,"organization_id": string,"privacy_trim_m"?: number,"profile"?: Json | null,"splits"?: Json | null,"track": NonNullable<Json>
                  }
                  Update: {
                    "activity_id"?: string,"client_id"?: string,"created_at"?: string,"organization_id"?: string,"privacy_trim_m"?: number,"profile"?: Json | null,"splits"?: Json | null,"track"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_tracks_activity_id_fkey"
      columns: ["activity_id"]
isOneToOne: true
      referencedRelation: "activities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_tracks_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_tracks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_access_grants": {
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
                },"admin_reminders": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"organization_id": string,"sent_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"organization_id": string,"sent_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"organization_id"?: string,"sent_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_reminders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_usage_events": {
                  Row: {
                    "created_at": string,"feature": string,"id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feature": string,"id"?: string,"organization_id": string
                  }
                  Update: {
                    "created_at"?: string,"feature"?: string,"id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"api_keys": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expires_at": string | null,"id": string,"key_hash": string,"last_used_at": string | null,"mode": string,"name": string,"organization_id": string,"prefix": string,"rate_limit_per_min": number,"revoked_at": string | null,"scopes": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"key_hash": string,"last_used_at"?: string | null,"mode": string,"name": string,"organization_id": string,"prefix": string,"rate_limit_per_min"?: number,"revoked_at"?: string | null,"scopes": (string)[]
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"key_hash"?: string,"last_used_at"?: string | null,"mode"?: string,"name"?: string,"organization_id"?: string,"prefix"?: string,"rate_limit_per_min"?: number,"revoked_at"?: string | null,"scopes"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "api_keys_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"api_rate_buckets": {
                  Row: {
                    "hits": number,"key_id": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key_id": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"key_id"?: string,"window_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "api_rate_buckets_key_id_fkey"
      columns: ["key_id"]
isOneToOne: false
      referencedRelation: "api_keys"
      referencedColumns: ["id"]
    }
                  ]
                },"api_request_logs": {
                  Row: {
                    "created_at": string,"duration_ms": number | null,"id": string,"key_id": string | null,"method": string,"organization_id": string,"path": string,"status": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duration_ms"?: number | null,"id"?: string,"key_id"?: string | null,"method": string,"organization_id": string,"path": string,"status": number
                  }
                  Update: {
                    "created_at"?: string,"duration_ms"?: number | null,"id"?: string,"key_id"?: string | null,"method"?: string,"organization_id"?: string,"path"?: string,"status"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "api_request_logs_key_id_fkey"
      columns: ["key_id"]
isOneToOne: false
      referencedRelation: "api_keys"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "api_request_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"appointment_types": {
                  Row: {
                    "archived_at": string | null,"buffer_min": number,"cancel_notice_hours": number,"client_bookable": boolean,"created_at": string,"currency": string,"description": string | null,"duration_min": number,"id": string,"kind": Database["public"]['Enums']["appointment_kind"],"location": Database["public"]['Enums']["appointment_location"],"location_detail": string | null,"max_days_ahead": number,"min_notice_hours": number,"name": string,"organization_id": string,"price_cents": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"buffer_min"?: number,"cancel_notice_hours"?: number,"client_bookable"?: boolean,"created_at"?: string,"currency"?: string,"description"?: string | null,"duration_min": number,"id"?: string,"kind"?: Database["public"]['Enums']["appointment_kind"],"location"?: Database["public"]['Enums']["appointment_location"],"location_detail"?: string | null,"max_days_ahead"?: number,"min_notice_hours"?: number,"name": string,"organization_id": string,"price_cents"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"buffer_min"?: number,"cancel_notice_hours"?: number,"client_bookable"?: boolean,"created_at"?: string,"currency"?: string,"description"?: string | null,"duration_min"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["appointment_kind"],"location"?: Database["public"]['Enums']["appointment_location"],"location_detail"?: string | null,"max_days_ahead"?: number,"min_notice_hours"?: number,"name"?: string,"organization_id"?: string,"price_cents"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_types_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "blocked_until": string,"booked_by_client": boolean,"buffer_min": number,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"description": string | null,"ends_at": string,"host_user_id": string,"id": string,"kind": Database["public"]['Enums']["appointment_kind"],"lead_id": string | null,"location": Database["public"]['Enums']["appointment_location"],"location_detail": string | null,"meeting_url": string | null,"organization_id": string,"payment_hold_until": string | null,"payment_id": string | null,"series_id": string | null,"starts_at": string,"status": Database["public"]['Enums']["appointment_status"],"title": string,"type_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_until"?: string,"booked_by_client"?: boolean,"buffer_min"?: number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at": string,"host_user_id": string,"id"?: string,"kind"?: Database["public"]['Enums']["appointment_kind"],"lead_id"?: string | null,"location"?: Database["public"]['Enums']["appointment_location"],"location_detail"?: string | null,"meeting_url"?: string | null,"organization_id": string,"payment_hold_until"?: string | null,"payment_id"?: string | null,"series_id"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["appointment_status"],"title": string,"type_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "blocked_until"?: string,"booked_by_client"?: boolean,"buffer_min"?: number,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string,"host_user_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["appointment_kind"],"lead_id"?: string | null,"location"?: Database["public"]['Enums']["appointment_location"],"location_detail"?: string | null,"meeting_url"?: string | null,"organization_id"?: string,"payment_hold_until"?: string | null,"payment_id"?: string | null,"series_id"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["appointment_status"],"title"?: string,"type_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "coaching_payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_type_id_fkey"
      columns: ["type_id"]
isOneToOne: false
      referencedRelation: "appointment_types"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_results": {
                  Row: {
                    "assessment_id": string,"client_id": string,"note": string | null,"organization_id": string,"test_key": string,"value": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment_id": string,"client_id": string,"note"?: string | null,"organization_id": string,"test_key": string,"value"?: number | null
                  }
                  Update: {
                    "assessment_id"?: string,"client_id"?: string,"note"?: string | null,"organization_id"?: string,"test_key"?: string,"value"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_results_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_templates": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"name": string,"organization_id": string,"tests": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name": string,"organization_id": string,"tests": NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"tests"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"assessments": {
                  Row: {
                    "client_id": string,"coach_comment": string | null,"created_at": string,"created_by": string | null,"id": string,"organization_id": string,"performed_on": string,"template_id": string | null,"tests": NonNullable<Json>,"title": string,"updated_at": string,"visible_to_client": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"coach_comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id": string,"performed_on": string,"template_id"?: string | null,"tests": NonNullable<Json>,"title": string,"updated_at"?: string,"visible_to_client"?: boolean
                  }
                  Update: {
                    "client_id"?: string,"coach_comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id"?: string,"performed_on"?: string,"template_id"?: string | null,"tests"?: NonNullable<Json>,"title"?: string,"updated_at"?: string,"visible_to_client"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessments_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "assessment_templates"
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
                },"automation_runs": {
                  Row: {
                    "attempts": number,"automation_id": string,"client_id": string | null,"created_at": string,"dedupe_key": string,"finished_at": string | null,"id": string,"last_error": string | null,"next_step": number,"organization_id": string,"result": Json | null,"scheduled_for": string,"started_at": string | null,"status": Database["public"]['Enums']["automation_run_status"],"subject_id": string | null,"trigger": Database["public"]['Enums']["automation_trigger"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"automation_id": string,"client_id"?: string | null,"created_at"?: string,"dedupe_key": string,"finished_at"?: string | null,"id"?: string,"last_error"?: string | null,"next_step"?: number,"organization_id": string,"result"?: Json | null,"scheduled_for"?: string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["automation_run_status"],"subject_id"?: string | null,"trigger": Database["public"]['Enums']["automation_trigger"]
                  }
                  Update: {
                    "attempts"?: number,"automation_id"?: string,"client_id"?: string | null,"created_at"?: string,"dedupe_key"?: string,"finished_at"?: string | null,"id"?: string,"last_error"?: string | null,"next_step"?: number,"organization_id"?: string,"result"?: Json | null,"scheduled_for"?: string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["automation_run_status"],"subject_id"?: string | null,"trigger"?: Database["public"]['Enums']["automation_trigger"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "automation_runs_automation_id_fkey"
      columns: ["automation_id"]
isOneToOne: false
      referencedRelation: "automations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "automation_runs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "automation_runs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"automation_settings": {
                  Row: {
                    "organization_id": string,"quiet_end": string,"quiet_hours_enabled": boolean,"quiet_start": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"quiet_end"?: string,"quiet_hours_enabled"?: boolean,"quiet_start"?: string,"updated_at"?: string
                  }
                  Update: {
                    "organization_id"?: string,"quiet_end"?: string,"quiet_hours_enabled"?: boolean,"quiet_start"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "automation_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"automations": {
                  Row: {
                    "actions": NonNullable<Json>,"conditions": NonNullable<Json>,"config": NonNullable<Json>,"created_at": string,"created_by": string | null,"enabled": boolean,"id": string,"is_system": boolean,"name": string,"organization_id": string,"trigger": Database["public"]['Enums']["automation_trigger"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actions": NonNullable<Json>,"conditions"?: NonNullable<Json>,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"enabled"?: boolean,"id"?: string,"is_system"?: boolean,"name": string,"organization_id": string,"trigger": Database["public"]['Enums']["automation_trigger"],"updated_at"?: string
                  }
                  Update: {
                    "actions"?: NonNullable<Json>,"conditions"?: NonNullable<Json>,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"enabled"?: boolean,"id"?: string,"is_system"?: boolean,"name"?: string,"organization_id"?: string,"trigger"?: Database["public"]['Enums']["automation_trigger"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "automations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"availability_exceptions": {
                  Row: {
                    "created_at": string,"ends_at": string,"id": string,"note": string | null,"organization_id": string,"starts_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"id"?: string,"note"?: string | null,"organization_id": string,"starts_at": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"id"?: string,"note"?: string | null,"organization_id"?: string,"starts_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_exceptions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"availability_rules": {
                  Row: {
                    "created_at": string,"end_time": string,"id": string,"organization_id": string,"start_time": string,"user_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_time": string,"id"?: string,"organization_id": string,"start_time": string,"user_id": string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"end_time"?: string,"id"?: string,"organization_id"?: string,"start_time"?: string,"user_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_rules_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"base_foods": {
                  Row: {
                    "aliases": string,"carbs_g": number | null,"created_at": string,"curated": boolean,"fat_g": number | null,"fiber_g": number | null,"id": string,"kcal": number | null,"micros": NonNullable<Json>,"name_de": string,"name_en": string | null,"name_tr": string | null,"norm_de": string | null,"norm_en": string | null,"norm_tr": string | null,"portions": NonNullable<Json>,"protein_g": number | null,"salt_g": number | null,"search_norm": string | null,"source": string,"source_code": string,"source_name_de": string,"sugar_g": number | null,"unit": Database["public"]['Enums']["food_unit"]
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: string,"carbs_g"?: number | null,"created_at"?: string,"curated"?: boolean,"fat_g"?: number | null,"fiber_g"?: number | null,"id"?: string,"kcal"?: number | null,"micros"?: NonNullable<Json>,"name_de": string,"name_en"?: string | null,"name_tr"?: string | null,"norm_de"?: never,"norm_en"?: never,"norm_tr"?: never,"portions"?: NonNullable<Json>,"protein_g"?: number | null,"salt_g"?: number | null,"search_norm"?: never,"source"?: string,"source_code": string,"source_name_de": string,"sugar_g"?: number | null,"unit"?: Database["public"]['Enums']["food_unit"]
                  }
                  Update: {
                    "aliases"?: string,"carbs_g"?: number | null,"created_at"?: string,"curated"?: boolean,"fat_g"?: number | null,"fiber_g"?: number | null,"id"?: string,"kcal"?: number | null,"micros"?: NonNullable<Json>,"name_de"?: string,"name_en"?: string | null,"name_tr"?: string | null,"norm_de"?: never,"norm_en"?: never,"norm_tr"?: never,"portions"?: NonNullable<Json>,"protein_g"?: number | null,"salt_g"?: number | null,"search_norm"?: never,"source"?: string,"source_code"?: string,"source_name_de"?: string,"sugar_g"?: number | null,"unit"?: Database["public"]['Enums']["food_unit"]
                  }
                  Relationships: [
                    
                  ]
                },"billing_invoices": {
                  Row: {
                    "amount_due": number,"amount_paid": number,"attempted_at": string | null,"created_at": string,"currency": string,"hosted_invoice_url": string | null,"id": string,"invoice_pdf": string | null,"number": string | null,"organization_id": string,"period_end": string | null,"period_start": string | null,"status": string,"stripe_invoice_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_due"?: number,"amount_paid"?: number,"attempted_at"?: string | null,"created_at"?: string,"currency"?: string,"hosted_invoice_url"?: string | null,"id"?: string,"invoice_pdf"?: string | null,"number"?: string | null,"organization_id": string,"period_end"?: string | null,"period_start"?: string | null,"status": string,"stripe_invoice_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_due"?: number,"amount_paid"?: number,"attempted_at"?: string | null,"created_at"?: string,"currency"?: string,"hosted_invoice_url"?: string | null,"id"?: string,"invoice_pdf"?: string | null,"number"?: string | null,"organization_id"?: string,"period_end"?: string | null,"period_start"?: string | null,"status"?: string,"stripe_invoice_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_invoices_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"body_limits": {
                  Row: {
                    "areas": (string)[],"client_id": string,"note": string | null,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "areas"?: (string)[],"client_id": string,"note"?: string | null,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "areas"?: (string)[],"client_id"?: string,"note"?: string | null,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "body_limits_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "body_limits_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"body_measurements": {
                  Row: {
                    "checkin_id": string | null,"client_id": string,"created_at": string,"created_by": string | null,"id": string,"measured_on": string,"metric_key": string,"organization_id": string,"source": string,"source_note": string | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "checkin_id"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"id": string,"measured_on": string,"metric_key": string,"organization_id": string,"source"?: string,"source_note"?: string | null,"value": number
                  }
                  Update: {
                    "checkin_id"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"measured_on"?: string,"metric_key"?: string,"organization_id"?: string,"source"?: string,"source_note"?: string | null,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "body_measurements_checkin_id_fkey"
      columns: ["checkin_id"]
isOneToOne: false
      referencedRelation: "checkins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "body_measurements_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "body_measurements_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_foods": {
                  Row: {
                    "barcode": string,"brand": string | null,"carbs_g": number | null,"fat_g": number | null,"fiber_g": number | null,"imported_at": string,"kcal": number,"name": string,"protein_g": number | null,"salt_g": number | null,"scans": number,"search_norm": string | null,"serving_label": string | null,"serving_size": number | null,"sold_de": boolean,"sold_tr": boolean,"sugar_g": number | null,"unit": Database["public"]['Enums']["food_unit"]
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode": string,"brand"?: string | null,"carbs_g"?: number | null,"fat_g"?: number | null,"fiber_g"?: number | null,"imported_at"?: string,"kcal": number,"name": string,"protein_g"?: number | null,"salt_g"?: number | null,"scans"?: number,"search_norm"?: never,"serving_label"?: string | null,"serving_size"?: number | null,"sold_de"?: boolean,"sold_tr"?: boolean,"sugar_g"?: number | null,"unit"?: Database["public"]['Enums']["food_unit"]
                  }
                  Update: {
                    "barcode"?: string,"brand"?: string | null,"carbs_g"?: number | null,"fat_g"?: number | null,"fiber_g"?: number | null,"imported_at"?: string,"kcal"?: number,"name"?: string,"protein_g"?: number | null,"salt_g"?: number | null,"scans"?: number,"search_norm"?: never,"serving_label"?: string | null,"serving_size"?: number | null,"sold_de"?: boolean,"sold_tr"?: boolean,"sugar_g"?: number | null,"unit"?: Database["public"]['Enums']["food_unit"]
                  }
                  Relationships: [
                    
                  ]
                },"caffeine_logs": {
                  Row: {
                    "client_id": string,"created_at": string,"id": string,"kind": string,"mg": number,"organization_id": string,"taken_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"id": string,"kind"?: string,"mg": number,"organization_id": string,"taken_at": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"mg"?: number,"organization_id"?: string,"taken_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "caffeine_logs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "caffeine_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_feeds": {
                  Row: {
                    "created_at": string,"last_used_at": string | null,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_used_at"?: string | null,"token_hash": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"last_used_at"?: string | null,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"challenge_entries": {
                  Row: {
                    "challenge_id": string,"client_id": string,"created_at": string,"entry_date": string,"id": string,"organization_id": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"client_id": string,"created_at"?: string,"entry_date": string,"id"?: string,"organization_id": string,"value": number
                  }
                  Update: {
                    "challenge_id"?: string,"client_id"?: string,"created_at"?: string,"entry_date"?: string,"id"?: string,"organization_id"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_entries_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_entries_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_entries_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_participants": {
                  Row: {
                    "alias": string,"challenge_id": string,"client_id": string,"hidden": boolean,"joined_at": string,"organization_id": string,"show_name": boolean,"team_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"challenge_id": string,"client_id": string,"hidden"?: boolean,"joined_at"?: string,"organization_id": string,"show_name"?: boolean,"team_id"?: string | null
                  }
                  Update: {
                    "alias"?: string,"challenge_id"?: string,"client_id"?: string,"hidden"?: boolean,"joined_at"?: string,"organization_id"?: string,"show_name"?: boolean,"team_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_participants_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_participants_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_participants_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_participants_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "challenge_teams"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_teams": {
                  Row: {
                    "challenge_id": string,"color": string,"created_at": string,"id": string,"name": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"color"?: string,"created_at"?: string,"id"?: string,"name": string,"organization_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"color"?: string,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_teams_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_teams_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "created_at": string,"created_by": string | null,"custom_unit": string | null,"description": string | null,"ends_on": string,"group_id": string | null,"id": string,"leaderboard": string,"metric": string,"organization_id": string,"starts_on": string,"status": string,"target": number | null,"team_mode": string,"team_scoring": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"custom_unit"?: string | null,"description"?: string | null,"ends_on": string,"group_id"?: string | null,"id"?: string,"leaderboard"?: string,"metric": string,"organization_id": string,"starts_on": string,"status"?: string,"target"?: number | null,"team_mode"?: string,"team_scoring"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"custom_unit"?: string | null,"description"?: string | null,"ends_on"?: string,"group_id"?: string | null,"id"?: string,"leaderboard"?: string,"metric"?: string,"organization_id"?: string,"starts_on"?: string,"status"?: string,"target"?: number | null,"team_mode"?: string,"team_scoring"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenges_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "client_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenges_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_answers": {
                  Row: {
                    "checkin_id": string,"client_id": string,"kind": Database["public"]['Enums']["checkin_question_kind"],"metric_key": string | null,"organization_id": string,"question_key": string,"value_bool": boolean | null,"value_choices": (string)[] | null,"value_number": number | null,"value_text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "checkin_id": string,"client_id": string,"kind": Database["public"]['Enums']["checkin_question_kind"],"metric_key"?: string | null,"organization_id": string,"question_key": string,"value_bool"?: boolean | null,"value_choices"?: (string)[] | null,"value_number"?: number | null,"value_text"?: string | null
                  }
                  Update: {
                    "checkin_id"?: string,"client_id"?: string,"kind"?: Database["public"]['Enums']["checkin_question_kind"],"metric_key"?: string | null,"organization_id"?: string,"question_key"?: string,"value_bool"?: boolean | null,"value_choices"?: (string)[] | null,"value_number"?: number | null,"value_text"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_answers_checkin_id_fkey"
      columns: ["checkin_id"]
isOneToOne: false
      referencedRelation: "checkins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_answers_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_answers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_attachments": {
                  Row: {
                    "checkin_id": string,"client_id": string,"file_id": string,"organization_id": string,"question_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checkin_id": string,"client_id": string,"file_id": string,"organization_id": string,"question_key": string
                  }
                  Update: {
                    "checkin_id"?: string,"client_id"?: string,"file_id"?: string,"organization_id"?: string,"question_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_attachments_checkin_id_fkey"
      columns: ["checkin_id"]
isOneToOne: false
      referencedRelation: "checkins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_attachments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_attachments_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_attachments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_feedback": {
                  Row: {
                    "author_id": string | null,"body": string | null,"checkin_id": string,"client_id": string,"created_at": string,"file_id": string | null,"id": string,"kind": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body"?: string | null,"checkin_id": string,"client_id": string,"created_at"?: string,"file_id"?: string | null,"id"?: string,"kind"?: string,"organization_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string | null,"checkin_id"?: string,"client_id"?: string,"created_at"?: string,"file_id"?: string | null,"id"?: string,"kind"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_feedback_checkin_id_fkey"
      columns: ["checkin_id"]
isOneToOne: false
      referencedRelation: "checkins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_feedback_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_feedback_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_feedback_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_questions": {
                  Row: {
                    "config": NonNullable<Json>,"help": string | null,"id": string,"key": string,"kind": Database["public"]['Enums']["checkin_question_kind"],"label": string,"metric_key": string | null,"organization_id": string,"position": number,"required": boolean,"template_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"help"?: string | null,"id"?: string,"key": string,"kind": Database["public"]['Enums']["checkin_question_kind"],"label": string,"metric_key"?: string | null,"organization_id": string,"position": number,"required"?: boolean,"template_id": string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"help"?: string | null,"id"?: string,"key"?: string,"kind"?: Database["public"]['Enums']["checkin_question_kind"],"label"?: string,"metric_key"?: string | null,"organization_id"?: string,"position"?: number,"required"?: boolean,"template_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_questions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_questions_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "checkin_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_schedules": {
                  Row: {
                    "active": boolean,"client_id": string,"created_at": string,"created_by": string | null,"id": string,"interval_days": number,"organization_id": string,"start_date": string,"template_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"client_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"interval_days": number,"organization_id": string,"start_date": string,"template_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"interval_days"?: number,"organization_id"?: string,"start_date"?: string,"template_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_schedules_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_schedules_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_schedules_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "checkin_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_templates": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_tokens": {
                  Row: {
                    "client_id": string,"created_at": string,"expires_at": string,"organization_id": string,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"expires_at": string,"organization_id": string,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"expires_at"?: string,"organization_id"?: string,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_tokens_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_tokens_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"checkin_voice_notes": {
                  Row: {
                    "checkin_id": string,"client_id": string,"created_at": string,"filled_keys": (string)[],"organization_id": string,"points": (string)[],"summary": string,"transcript": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checkin_id": string,"client_id": string,"created_at"?: string,"filled_keys"?: (string)[],"organization_id": string,"points"?: (string)[],"summary": string,"transcript": string,"updated_at"?: string
                  }
                  Update: {
                    "checkin_id"?: string,"client_id"?: string,"created_at"?: string,"filled_keys"?: (string)[],"organization_id"?: string,"points"?: (string)[],"summary"?: string,"transcript"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkin_voice_notes_checkin_id_fkey"
      columns: ["checkin_id"]
isOneToOne: true
      referencedRelation: "checkins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_voice_notes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkin_voice_notes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"checkins": {
                  Row: {
                    "call_requested": boolean,"client_id": string,"client_note": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"due_date": string,"id": string,"needs_followup": boolean,"organization_id": string,"questions": NonNullable<Json>,"reviewed_at": string | null,"reviewed_by": string | null,"schedule_id": string | null,"status": Database["public"]['Enums']["checkin_status"],"submitted_at": string | null,"template_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "call_requested"?: boolean,"client_id": string,"client_note"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_date": string,"id"?: string,"needs_followup"?: boolean,"organization_id": string,"questions": NonNullable<Json>,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"schedule_id"?: string | null,"status"?: Database["public"]['Enums']["checkin_status"],"submitted_at"?: string | null,"template_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "call_requested"?: boolean,"client_id"?: string,"client_note"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_date"?: string,"id"?: string,"needs_followup"?: boolean,"organization_id"?: string,"questions"?: NonNullable<Json>,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"schedule_id"?: string | null,"status"?: Database["public"]['Enums']["checkin_status"],"submitted_at"?: string | null,"template_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkins_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkins_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkins_schedule_id_fkey"
      columns: ["schedule_id"]
isOneToOne: false
      referencedRelation: "checkin_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkins_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "checkin_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"class_bookings": {
                  Row: {
                    "checked_in_at": string | null,"class_id": string,"client_id": string,"created_at": string,"id": string,"organization_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_in_at"?: string | null,"class_id": string,"client_id": string,"created_at"?: string,"id"?: string,"organization_id": string,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "checked_in_at"?: string | null,"class_id"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_bookings_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "studio_classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_bookings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_bookings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_achievements": {
                  Row: {
                    "achievement_key": string,"client_id": string,"organization_id": string,"seen_at": string | null,"unlocked_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achievement_key": string,"client_id": string,"organization_id": string,"seen_at"?: string | null,"unlocked_at"?: string
                  }
                  Update: {
                    "achievement_key"?: string,"client_id"?: string,"organization_id"?: string,"seen_at"?: string | null,"unlocked_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_achievements_achievement_key_fkey"
      columns: ["achievement_key"]
isOneToOne: false
      referencedRelation: "achievement_definitions"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "client_achievements_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_achievements_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_circuits": {
                  Row: {
                    "client_id": string,"config": NonNullable<Json>,"created_at": string,"created_by": string | null,"exercises": NonNullable<Json>,"id": string,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"config": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"exercises": NonNullable<Json>,"id": string,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"exercises"?: NonNullable<Json>,"id"?: string,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_circuits_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_circuits_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_food_prices": {
                  Row: {
                    "client_id": string,"created_at": string,"id": string,"name": string,"organization_id": string,"pack_g": number,"price_cents": number,"protein_per_100": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"id": string,"name": string,"organization_id": string,"pack_g": number,"price_cents": number,"protein_per_100": number,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"pack_g"?: number,"price_cents"?: number,"protein_per_100"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_food_prices_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_food_prices_organization_id_fkey"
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
                    "client_visible": boolean,"color": string | null,"created_at": string,"description": string | null,"id": string,"name": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_visible"?: boolean,"color"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"name": string,"organization_id": string
                  }
                  Update: {
                    "client_visible"?: boolean,"color"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string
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
                },"client_imported_recipes": {
                  Row: {
                    "carbs_g": number | null,"client_id": string,"created_at": string,"fat_g": number | null,"id": string,"ingredients": (string)[],"kcal": number | null,"minutes": number | null,"name": string,"organization_id": string,"protein_g": number | null,"servings": number,"source_url": string,"steps": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carbs_g"?: number | null,"client_id": string,"created_at"?: string,"fat_g"?: number | null,"id": string,"ingredients"?: (string)[],"kcal"?: number | null,"minutes"?: number | null,"name": string,"organization_id": string,"protein_g"?: number | null,"servings"?: number,"source_url": string,"steps"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "carbs_g"?: number | null,"client_id"?: string,"created_at"?: string,"fat_g"?: number | null,"id"?: string,"ingredients"?: (string)[],"kcal"?: number | null,"minutes"?: number | null,"name"?: string,"organization_id"?: string,"protein_g"?: number | null,"servings"?: number,"source_url"?: string,"steps"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_imported_recipes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_imported_recipes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_memories": {
                  Row: {
                    "body": string,"client_id": string,"created_at": string,"created_by": string | null,"id": string,"organization_id": string,"remind_on": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"client_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id": string,"remind_on"?: string | null
                  }
                  Update: {
                    "body"?: string,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id"?: string,"remind_on"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_memories_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_memories_organization_id_fkey"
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
                },"client_nutrition_settings": {
                  Row: {
                    "adaptive_enabled": boolean,"allergies": string | null,"allergies_consent_at": string | null,"bank_boost": (number)[],"bank_min_by_staff": boolean,"bank_min_unit": string,"bank_min_value": number | null,"bank_mode": string,"bank_protein_fixed": boolean,"carbs_goal_g": number | null,"client_id": string,"fat_goal_g": number | null,"goals_set_by_staff": boolean,"hide_body_weight": boolean,"hide_calories": boolean,"kcal_goal": number | null,"organization_id": string,"pause_from": string | null,"pause_mode": string | null,"pause_until": string | null,"preferences": string | null,"protein_goal_g": number | null,"rest_carbs_goal_g": number | null,"rest_fat_goal_g": number | null,"rest_kcal_goal": number | null,"rest_protein_goal_g": number | null,"training_weekdays": (number)[],"updated_at": string,"week_start": number,"weekly_rate_kg": number
                  }
                  ComputedFields: never
                  Insert: {
                    "adaptive_enabled"?: boolean,"allergies"?: string | null,"allergies_consent_at"?: string | null,"bank_boost"?: (number)[],"bank_min_by_staff"?: boolean,"bank_min_unit"?: string,"bank_min_value"?: number | null,"bank_mode"?: string,"bank_protein_fixed"?: boolean,"carbs_goal_g"?: number | null,"client_id": string,"fat_goal_g"?: number | null,"goals_set_by_staff"?: boolean,"hide_body_weight"?: boolean,"hide_calories"?: boolean,"kcal_goal"?: number | null,"organization_id": string,"pause_from"?: string | null,"pause_mode"?: string | null,"pause_until"?: string | null,"preferences"?: string | null,"protein_goal_g"?: number | null,"rest_carbs_goal_g"?: number | null,"rest_fat_goal_g"?: number | null,"rest_kcal_goal"?: number | null,"rest_protein_goal_g"?: number | null,"training_weekdays"?: (number)[],"updated_at"?: string,"week_start"?: number,"weekly_rate_kg"?: number
                  }
                  Update: {
                    "adaptive_enabled"?: boolean,"allergies"?: string | null,"allergies_consent_at"?: string | null,"bank_boost"?: (number)[],"bank_min_by_staff"?: boolean,"bank_min_unit"?: string,"bank_min_value"?: number | null,"bank_mode"?: string,"bank_protein_fixed"?: boolean,"carbs_goal_g"?: number | null,"client_id"?: string,"fat_goal_g"?: number | null,"goals_set_by_staff"?: boolean,"hide_body_weight"?: boolean,"hide_calories"?: boolean,"kcal_goal"?: number | null,"organization_id"?: string,"pause_from"?: string | null,"pause_mode"?: string | null,"pause_until"?: string | null,"preferences"?: string | null,"protein_goal_g"?: number | null,"rest_carbs_goal_g"?: number | null,"rest_fat_goal_g"?: number | null,"rest_kcal_goal"?: number | null,"rest_protein_goal_g"?: number | null,"training_weekdays"?: (number)[],"updated_at"?: string,"week_start"?: number,"weekly_rate_kg"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_nutrition_settings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_nutrition_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_pulses": {
                  Row: {
                    "answered_at": string | null,"asked_at": string,"client_id": string,"comment": string | null,"id": string,"organization_id": string,"score": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string | null,"asked_at"?: string,"client_id": string,"comment"?: string | null,"id"?: string,"organization_id": string,"score"?: number | null
                  }
                  Update: {
                    "answered_at"?: string | null,"asked_at"?: string,"client_id"?: string,"comment"?: string | null,"id"?: string,"organization_id"?: string,"score"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_pulses_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_pulses_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_questions": {
                  Row: {
                    "answer": string | null,"answered_at": string | null,"answered_by": string | null,"body": string,"client_id": string,"created_at": string,"id": string,"organization_id": string,"status": string,"topic": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"answered_at"?: string | null,"answered_by"?: string | null,"body": string,"client_id": string,"created_at"?: string,"id"?: string,"organization_id": string,"status"?: string,"topic"?: string,"updated_at"?: string
                  }
                  Update: {
                    "answer"?: string | null,"answered_at"?: string | null,"answered_by"?: string | null,"body"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"status"?: string,"topic"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_questions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_questions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_referral_programs": {
                  Row: {
                    "enabled": boolean,"organization_id": string,"reward": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"organization_id": string,"reward"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "enabled"?: boolean,"organization_id"?: string,"reward"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_referral_programs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_reports": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"client_id": string,"coach_comment": string | null,"created_at": string,"created_by": string | null,"data": Json | null,"data_generated_at": string | null,"id": string,"intro": string | null,"organization_id": string,"period_from": string,"period_to": string,"read_at": string | null,"sections": (string)[],"sent_at": string | null,"status": string,"template_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"client_id": string,"coach_comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"data"?: Json | null,"data_generated_at"?: string | null,"id"?: string,"intro"?: string | null,"organization_id": string,"period_from": string,"period_to": string,"read_at"?: string | null,"sections": (string)[],"sent_at"?: string | null,"status"?: string,"template_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"client_id"?: string,"coach_comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"data"?: Json | null,"data_generated_at"?: string | null,"id"?: string,"intro"?: string | null,"organization_id"?: string,"period_from"?: string,"period_to"?: string,"read_at"?: string | null,"sections"?: (string)[],"sent_at"?: string | null,"status"?: string,"template_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_reports_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_reports_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_reports_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "report_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"client_rewards": {
                  Row: {
                    "claimed_at": string | null,"client_id": string,"created_at": string,"id": string,"metric": string,"organization_id": string,"starts_on": string,"target": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"client_id": string,"created_at"?: string,"id": string,"metric": string,"organization_id": string,"starts_on"?: string,"target": number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "claimed_at"?: string | null,"client_id"?: string,"created_at"?: string,"id"?: string,"metric"?: string,"organization_id"?: string,"starts_on"?: string,"target"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_rewards_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_rewards_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_shopping_lists": {
                  Row: {
                    "checked": (string)[],"client_id": string,"created_at": string,"created_by": string | null,"extras": NonNullable<Json>,"organization_id": string,"people": number,"period_days": number,"period_start": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked"?: (string)[],"client_id": string,"created_at"?: string,"created_by"?: string | null,"extras"?: NonNullable<Json>,"organization_id": string,"people"?: number,"period_days"?: number,"period_start": string,"updated_at"?: string
                  }
                  Update: {
                    "checked"?: (string)[],"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"extras"?: NonNullable<Json>,"organization_id"?: string,"people"?: number,"period_days"?: number,"period_start"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_shopping_lists_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_shopping_lists_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_social_consents": {
                  Row: {
                    "allow_photos": boolean,"allow_strength": boolean,"allow_training": boolean,"allow_website": boolean,"allow_weight": boolean,"client_id": string,"consent_at": string | null,"created_at": string,"display_name": string | null,"id": string,"name_mode": string | null,"organization_id": string,"quote": string | null,"requested_at": string | null,"requested_by": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_photos"?: boolean,"allow_strength"?: boolean,"allow_training"?: boolean,"allow_website"?: boolean,"allow_weight"?: boolean,"client_id": string,"consent_at"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"name_mode"?: string | null,"organization_id": string,"quote"?: string | null,"requested_at"?: string | null,"requested_by"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "allow_photos"?: boolean,"allow_strength"?: boolean,"allow_training"?: boolean,"allow_website"?: boolean,"allow_weight"?: boolean,"client_id"?: string,"consent_at"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"name_mode"?: string | null,"organization_id"?: string,"quote"?: string | null,"requested_at"?: string | null,"requested_by"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_social_consents_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_social_consents_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_status_events": {
                  Row: {
                    "changed_at": string,"client_id": string,"from_status": Database["public"]['Enums']["client_status"] | null,"id": number,"organization_id": string,"to_status": Database["public"]['Enums']["client_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"client_id": string,"from_status"?: Database["public"]['Enums']["client_status"] | null,"id"?: never,"organization_id": string,"to_status": Database["public"]['Enums']["client_status"]
                  }
                  Update: {
                    "changed_at"?: string,"client_id"?: string,"from_status"?: Database["public"]['Enums']["client_status"] | null,"id"?: never,"organization_id"?: string,"to_status"?: Database["public"]['Enums']["client_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_status_events_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_status_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"client_testimonials": {
                  Row: {
                    "body": string | null,"client_id": string,"consent_at": string | null,"created_at": string,"display_name": string | null,"id": string,"name_mode": string | null,"organization_id": string,"published_at": string | null,"requested_at": string | null,"requested_by": string | null,"status": string,"submitted_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"client_id": string,"consent_at"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"name_mode"?: string | null,"organization_id": string,"published_at"?: string | null,"requested_at"?: string | null,"requested_by"?: string | null,"status"?: string,"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string | null,"client_id"?: string,"consent_at"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"name_mode"?: string | null,"organization_id"?: string,"published_at"?: string | null,"requested_at"?: string | null,"requested_by"?: string | null,"status"?: string,"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_testimonials_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_testimonials_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "archived_at": string | null,"avatar_file_id": string | null,"avatar_path": string | null,"birth_date": string | null,"client_number": number,"coaching_end": string | null,"coaching_start": string | null,"created_at": string,"created_by": string | null,"custom_fields": NonNullable<Json>,"email": string | null,"first_name": string,"follow_up_at": string | null,"goals": string | null,"home_location_id": string | null,"id": string,"is_demo": boolean,"last_activity_at": string | null,"last_name": string,"organization_id": string,"package_id": string | null,"phone": string | null,"status": Database["public"]['Enums']["client_status"],"tags": (string)[],"training_experience": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"avatar_file_id"?: string | null,"avatar_path"?: string | null,"birth_date"?: string | null,"client_number"?: number,"coaching_end"?: string | null,"coaching_start"?: string | null,"created_at"?: string,"created_by"?: string | null,"custom_fields"?: NonNullable<Json>,"email"?: string | null,"first_name": string,"follow_up_at"?: string | null,"goals"?: string | null,"home_location_id"?: string | null,"id"?: string,"is_demo"?: boolean,"last_activity_at"?: string | null,"last_name"?: string,"organization_id": string,"package_id"?: string | null,"phone"?: string | null,"status"?: Database["public"]['Enums']["client_status"],"tags"?: (string)[],"training_experience"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"avatar_file_id"?: string | null,"avatar_path"?: string | null,"birth_date"?: string | null,"client_number"?: number,"coaching_end"?: string | null,"coaching_start"?: string | null,"created_at"?: string,"created_by"?: string | null,"custom_fields"?: NonNullable<Json>,"email"?: string | null,"first_name"?: string,"follow_up_at"?: string | null,"goals"?: string | null,"home_location_id"?: string | null,"id"?: string,"is_demo"?: boolean,"last_activity_at"?: string | null,"last_name"?: string,"organization_id"?: string,"package_id"?: string | null,"phone"?: string | null,"status"?: Database["public"]['Enums']["client_status"],"tags"?: (string)[],"training_experience"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_avatar_file_id_fkey"
      columns: ["avatar_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_home_location_id_fkey"
      columns: ["home_location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_package_fk"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "coaching_packages"
      referencedColumns: ["id"]
    }
                  ]
                },"clothing_goals": {
                  Row: {
                    "achieved_at": string | null,"client_id": string,"created_at": string,"fit_log": NonNullable<Json>,"id": string,"label": string,"metric_key": string,"organization_id": string,"start_value": number,"target_value": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achieved_at"?: string | null,"client_id": string,"created_at"?: string,"fit_log"?: NonNullable<Json>,"id": string,"label": string,"metric_key": string,"organization_id": string,"start_value": number,"target_value": number,"updated_at"?: string
                  }
                  Update: {
                    "achieved_at"?: string | null,"client_id"?: string,"created_at"?: string,"fit_log"?: NonNullable<Json>,"id"?: string,"label"?: string,"metric_key"?: string,"organization_id"?: string,"start_value"?: number,"target_value"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clothing_goals_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clothing_goals_organization_id_fkey"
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
                },"coach_feedback_settings": {
                  Row: {
                    "organization_id": string,"pulse_enabled": boolean,"pulse_weeks": number,"review_enabled": boolean,"review_milestones": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"pulse_enabled"?: boolean,"pulse_weeks"?: number,"review_enabled"?: boolean,"review_milestones"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "organization_id"?: string,"pulse_enabled"?: boolean,"pulse_weeks"?: number,"review_enabled"?: boolean,"review_milestones"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_feedback_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_listings": {
                  Row: {
                    "bio": string | null,"focus_areas": (string)[],"formats": (string)[],"headline": string | null,"languages": (string)[],"location_text": string | null,"open_slots": number,"organization_id": string,"photo_path": string | null,"price_from": number | null,"published": boolean,"review_note": string | null,"review_status": string,"reviewed_at": string | null,"reviewed_by": string | null,"submitted_at": string | null,"updated_at": string,"video_path": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string | null,"focus_areas"?: (string)[],"formats"?: (string)[],"headline"?: string | null,"languages"?: (string)[],"location_text"?: string | null,"open_slots"?: number,"organization_id": string,"photo_path"?: string | null,"price_from"?: number | null,"published"?: boolean,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"submitted_at"?: string | null,"updated_at"?: string,"video_path"?: string | null
                  }
                  Update: {
                    "bio"?: string | null,"focus_areas"?: (string)[],"formats"?: (string)[],"headline"?: string | null,"languages"?: (string)[],"location_text"?: string | null,"open_slots"?: number,"organization_id"?: string,"photo_path"?: string | null,"price_from"?: number | null,"published"?: boolean,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"submitted_at"?: string | null,"updated_at"?: string,"video_path"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_listings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_reply_styles": {
                  Row: {
                    "notes": string,"organization_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "notes"?: string,"organization_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "notes"?: string,"organization_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_reply_styles_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_requests": {
                  Row: {
                    "appointment_id": string | null,"billing_error": string | null,"billing_state": string,"billing_updated_at": string | null,"client_id": string | null,"closed_at": string | null,"closed_reason": string | null,"coach_agreed_at": string | null,"consent_at": string,"created_at": string,"ended_at": string | null,"id": string,"import_categories": (string)[],"imported_at": string | null,"lead_id": string | null,"linked_at": string | null,"message": string,"organization_id": string,"personal_org_id": string,"proposal_note": string | null,"proposed_by": string | null,"requester_id": string,"status": string,"updated_at": string,"user_agreed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"billing_error"?: string | null,"billing_state"?: string,"billing_updated_at"?: string | null,"client_id"?: string | null,"closed_at"?: string | null,"closed_reason"?: string | null,"coach_agreed_at"?: string | null,"consent_at": string,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"import_categories"?: (string)[],"imported_at"?: string | null,"lead_id"?: string | null,"linked_at"?: string | null,"message": string,"organization_id": string,"personal_org_id": string,"proposal_note"?: string | null,"proposed_by"?: string | null,"requester_id": string,"status"?: string,"updated_at"?: string,"user_agreed_at"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string | null,"billing_error"?: string | null,"billing_state"?: string,"billing_updated_at"?: string | null,"client_id"?: string | null,"closed_at"?: string | null,"closed_reason"?: string | null,"coach_agreed_at"?: string | null,"consent_at"?: string,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"import_categories"?: (string)[],"imported_at"?: string | null,"lead_id"?: string | null,"linked_at"?: string | null,"message"?: string,"organization_id"?: string,"personal_org_id"?: string,"proposal_note"?: string | null,"proposed_by"?: string | null,"requester_id"?: string,"status"?: string,"updated_at"?: string,"user_agreed_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_requests_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_requests_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_requests_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_requests_personal_org_id_fkey"
      columns: ["personal_org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_reviews": {
                  Row: {
                    "author_id": string,"body": string | null,"coaching_from": string | null,"coaching_until": string | null,"created_at": string,"display_name": string | null,"id": string,"moderated_at": string | null,"moderated_by": string | null,"moderation_note": string | null,"organization_id": string,"published_at": string | null,"rating": number,"reply": string | null,"reply_at": string | null,"reply_by": string | null,"report_reason": string | null,"reported_at": string | null,"request_id": string,"show_name": boolean,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body"?: string | null,"coaching_from"?: string | null,"coaching_until"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"moderated_at"?: string | null,"moderated_by"?: string | null,"moderation_note"?: string | null,"organization_id": string,"published_at"?: string | null,"rating": number,"reply"?: string | null,"reply_at"?: string | null,"reply_by"?: string | null,"report_reason"?: string | null,"reported_at"?: string | null,"request_id": string,"show_name"?: boolean,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string | null,"coaching_from"?: string | null,"coaching_until"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"moderated_at"?: string | null,"moderated_by"?: string | null,"moderation_note"?: string | null,"organization_id"?: string,"published_at"?: string | null,"rating"?: number,"reply"?: string | null,"reply_at"?: string | null,"reply_by"?: string | null,"report_reason"?: string | null,"reported_at"?: string | null,"request_id"?: string,"show_name"?: boolean,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_reviews_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_reviews_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "coach_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_sites": {
                  Row: {
                    "about": string | null,"focus_areas": (string)[],"formats": (string)[],"headline": string | null,"imprint": string | null,"languages": (string)[],"location_text": string | null,"noindex": boolean,"organization_id": string,"package_ids": (string)[],"photo_path": string | null,"privacy": string | null,"published": boolean,"published_at": string | null,"qualifications": (string)[],"qualifications_confirmed_at": string | null,"seo_description": string | null,"seo_title": string | null,"show_application": boolean,"show_contact": boolean,"show_prices": boolean,"show_results_seal": boolean,"show_success_gallery": boolean,"updated_at": string,"waitlist_enabled": boolean,"waitlist_note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string | null,"focus_areas"?: (string)[],"formats"?: (string)[],"headline"?: string | null,"imprint"?: string | null,"languages"?: (string)[],"location_text"?: string | null,"noindex"?: boolean,"organization_id": string,"package_ids"?: (string)[],"photo_path"?: string | null,"privacy"?: string | null,"published"?: boolean,"published_at"?: string | null,"qualifications"?: (string)[],"qualifications_confirmed_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"show_application"?: boolean,"show_contact"?: boolean,"show_prices"?: boolean,"show_results_seal"?: boolean,"show_success_gallery"?: boolean,"updated_at"?: string,"waitlist_enabled"?: boolean,"waitlist_note"?: string | null
                  }
                  Update: {
                    "about"?: string | null,"focus_areas"?: (string)[],"formats"?: (string)[],"headline"?: string | null,"imprint"?: string | null,"languages"?: (string)[],"location_text"?: string | null,"noindex"?: boolean,"organization_id"?: string,"package_ids"?: (string)[],"photo_path"?: string | null,"privacy"?: string | null,"published"?: boolean,"published_at"?: string | null,"qualifications"?: (string)[],"qualifications_confirmed_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"show_application"?: boolean,"show_contact"?: boolean,"show_prices"?: boolean,"show_results_seal"?: boolean,"show_success_gallery"?: boolean,"updated_at"?: string,"waitlist_enabled"?: boolean,"waitlist_note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_sites_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"coach_substitutions": {
                  Row: {
                    "absent_member_id": string,"briefing": string | null,"cancelled_at": string | null,"chats_joined_at": string | null,"closed_at": string | null,"cover_chat": boolean,"cover_checkins": boolean,"created_at": string,"created_by": string | null,"ends_at": string,"handover_note": string | null,"id": string,"notify_clients": boolean,"organization_id": string,"starts_at": string,"substitute_member_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "absent_member_id": string,"briefing"?: string | null,"cancelled_at"?: string | null,"chats_joined_at"?: string | null,"closed_at"?: string | null,"cover_chat"?: boolean,"cover_checkins"?: boolean,"created_at"?: string,"created_by"?: string | null,"ends_at": string,"handover_note"?: string | null,"id"?: string,"notify_clients"?: boolean,"organization_id": string,"starts_at": string,"substitute_member_id": string,"updated_at"?: string
                  }
                  Update: {
                    "absent_member_id"?: string,"briefing"?: string | null,"cancelled_at"?: string | null,"chats_joined_at"?: string | null,"closed_at"?: string | null,"cover_chat"?: boolean,"cover_checkins"?: boolean,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string,"handover_note"?: string | null,"id"?: string,"notify_clients"?: boolean,"organization_id"?: string,"starts_at"?: string,"substitute_member_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coach_substitutions_absent_member_id_fkey"
      columns: ["absent_member_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_substitutions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coach_substitutions_substitute_member_id_fkey"
      columns: ["substitute_member_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["id"]
    }
                  ]
                },"coaching_contracts": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"auto_renew": boolean,"billing": Database["public"]['Enums']["billing_interval"],"body": string | null,"body_sha256": string | null,"cancel_effective_date": string | null,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"client_id": string,"created_at": string,"created_by": string | null,"currency": string,"end_date": string | null,"ended_at": string | null,"id": string,"individual_terms": string | null,"lead_id": string | null,"min_term_end": string | null,"notice_days": number,"organization_id": string,"package_id": string | null,"price_cents": number | null,"renewal_months": number | null,"sent_at": string | null,"services": (string)[],"start_date": string,"status": Database["public"]['Enums']["contract_status"],"stripe_subscription_id": string | null,"template_id": string | null,"template_version": number | null,"title": string,"trial_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"auto_renew"?: boolean,"billing": Database["public"]['Enums']["billing_interval"],"body"?: string | null,"body_sha256"?: string | null,"cancel_effective_date"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"end_date"?: string | null,"ended_at"?: string | null,"id"?: string,"individual_terms"?: string | null,"lead_id"?: string | null,"min_term_end"?: string | null,"notice_days"?: number,"organization_id": string,"package_id"?: string | null,"price_cents"?: number | null,"renewal_months"?: number | null,"sent_at"?: string | null,"services"?: (string)[],"start_date": string,"status"?: Database["public"]['Enums']["contract_status"],"stripe_subscription_id"?: string | null,"template_id"?: string | null,"template_version"?: number | null,"title": string,"trial_days"?: number,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"auto_renew"?: boolean,"billing"?: Database["public"]['Enums']["billing_interval"],"body"?: string | null,"body_sha256"?: string | null,"cancel_effective_date"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"end_date"?: string | null,"ended_at"?: string | null,"id"?: string,"individual_terms"?: string | null,"lead_id"?: string | null,"min_term_end"?: string | null,"notice_days"?: number,"organization_id"?: string,"package_id"?: string | null,"price_cents"?: number | null,"renewal_months"?: number | null,"sent_at"?: string | null,"services"?: (string)[],"start_date"?: string,"status"?: Database["public"]['Enums']["contract_status"],"stripe_subscription_id"?: string | null,"template_id"?: string | null,"template_version"?: number | null,"title"?: string,"trial_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coaching_contracts_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_contracts_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_contracts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_contracts_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "coaching_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_contracts_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "contract_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"coaching_packages": {
                  Row: {
                    "archived_at": string | null,"auto_renew": boolean,"billing": Database["public"]['Enums']["billing_interval"],"created_at": string,"currency": string,"description": string | null,"duration_months": number | null,"id": string,"is_active": boolean,"max_clients": number | null,"min_term_months": number,"name": string,"notice_days": number,"online_booking": boolean,"organization_id": string,"price_cents": number | null,"renewal_months": number | null,"services": (string)[],"template_id": string | null,"trial_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"auto_renew"?: boolean,"billing"?: Database["public"]['Enums']["billing_interval"],"created_at"?: string,"currency"?: string,"description"?: string | null,"duration_months"?: number | null,"id"?: string,"is_active"?: boolean,"max_clients"?: number | null,"min_term_months"?: number,"name": string,"notice_days"?: number,"online_booking"?: boolean,"organization_id": string,"price_cents"?: number | null,"renewal_months"?: number | null,"services"?: (string)[],"template_id"?: string | null,"trial_days"?: number,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"auto_renew"?: boolean,"billing"?: Database["public"]['Enums']["billing_interval"],"created_at"?: string,"currency"?: string,"description"?: string | null,"duration_months"?: number | null,"id"?: string,"is_active"?: boolean,"max_clients"?: number | null,"min_term_months"?: number,"name"?: string,"notice_days"?: number,"online_booking"?: boolean,"organization_id"?: string,"price_cents"?: number | null,"renewal_months"?: number | null,"services"?: (string)[],"template_id"?: string | null,"trial_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coaching_packages_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_packages_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "contract_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"coaching_payments": {
                  Row: {
                    "amount_cents": number,"checkout_expires_at": string | null,"checkout_url": string | null,"client_id": string,"contract_id": string | null,"course_id": string | null,"created_at": string,"created_by": string | null,"currency": string,"description": string,"due_date": string | null,"failure_count": number,"id": string,"invoice": Json | null,"invoice_issued_at": string | null,"invoice_number": string | null,"method": Database["public"]['Enums']["payment_method"] | null,"organization_id": string,"paid_at": string | null,"reference": string | null,"refunded_cents": number,"service_period_end": string | null,"service_period_start": string | null,"status": Database["public"]['Enums']["payment_status"],"stripe_checkout_session_id": string | null,"stripe_invoice_id": string | null,"stripe_payment_intent_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"checkout_expires_at"?: string | null,"checkout_url"?: string | null,"client_id": string,"contract_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description": string,"due_date"?: string | null,"failure_count"?: number,"id"?: string,"invoice"?: Json | null,"invoice_issued_at"?: string | null,"invoice_number"?: string | null,"method"?: Database["public"]['Enums']["payment_method"] | null,"organization_id": string,"paid_at"?: string | null,"reference"?: string | null,"refunded_cents"?: number,"service_period_end"?: string | null,"service_period_start"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"stripe_checkout_session_id"?: string | null,"stripe_invoice_id"?: string | null,"stripe_payment_intent_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"checkout_expires_at"?: string | null,"checkout_url"?: string | null,"client_id"?: string,"contract_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string,"due_date"?: string | null,"failure_count"?: number,"id"?: string,"invoice"?: Json | null,"invoice_issued_at"?: string | null,"invoice_number"?: string | null,"method"?: Database["public"]['Enums']["payment_method"] | null,"organization_id"?: string,"paid_at"?: string | null,"reference"?: string | null,"refunded_cents"?: number,"service_period_end"?: string | null,"service_period_start"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"stripe_checkout_session_id"?: string | null,"stripe_invoice_id"?: string | null,"stripe_payment_intent_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coaching_payments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_payments_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "coaching_contracts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_payments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coaching_payments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"community_bans": {
                  Row: {
                    "created_at": string,"created_by": string | null,"organization_id": string,"reason": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"organization_id": string,"reason"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"organization_id"?: string,"reason"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_bans_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"community_blocks": {
                  Row: {
                    "blocked_id": string,"blocked_name": string,"created_at": string,"organization_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_id": string,"blocked_name": string,"created_at"?: string,"organization_id": string,"user_id": string
                  }
                  Update: {
                    "blocked_id"?: string,"blocked_name"?: string,"created_at"?: string,"organization_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_blocks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"community_comments": {
                  Row: {
                    "author_id": string | null,"author_is_staff": boolean,"author_name": string,"body": string,"created_at": string,"hidden_at": string | null,"id": string,"organization_id": string,"post_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_is_staff"?: boolean,"author_name": string,"body": string,"created_at"?: string,"hidden_at"?: string | null,"id"?: string,"organization_id": string,"post_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_is_staff"?: boolean,"author_name"?: string,"body"?: string,"created_at"?: string,"hidden_at"?: string | null,"id"?: string,"organization_id"?: string,"post_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_comments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_comments_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "community_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"community_media": {
                  Row: {
                    "created_at": string,"detached_at": string | null,"height": number | null,"id": string,"kind": string,"mime_type": string,"organization_id": string,"path": string,"position": number,"post_id": string | null,"size_bytes": number,"space_id": string,"status": string,"uploaded_by": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"detached_at"?: string | null,"height"?: number | null,"id": string,"kind": string,"mime_type": string,"organization_id": string,"path": string,"position"?: number,"post_id"?: string | null,"size_bytes": number,"space_id": string,"status"?: string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"detached_at"?: string | null,"height"?: number | null,"id"?: string,"kind"?: string,"mime_type"?: string,"organization_id"?: string,"path"?: string,"position"?: number,"post_id"?: string | null,"size_bytes"?: number,"space_id"?: string,"status"?: string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_media_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_media_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "community_posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_media_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "community_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"community_poll_votes": {
                  Row: {
                    "created_at": string,"option_idx": number,"organization_id": string,"poll_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"option_idx": number,"organization_id": string,"poll_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"option_idx"?: number,"organization_id"?: string,"poll_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_poll_votes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_poll_votes_poll_id_fkey"
      columns: ["poll_id"]
isOneToOne: false
      referencedRelation: "community_polls"
      referencedColumns: ["id"]
    }
                  ]
                },"community_polls": {
                  Row: {
                    "closes_at": string | null,"created_at": string,"id": string,"multiple": boolean,"options": (string)[],"organization_id": string,"post_id": string,"question": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closes_at"?: string | null,"created_at"?: string,"id"?: string,"multiple"?: boolean,"options": (string)[],"organization_id": string,"post_id": string,"question": string
                  }
                  Update: {
                    "closes_at"?: string | null,"created_at"?: string,"id"?: string,"multiple"?: boolean,"options"?: (string)[],"organization_id"?: string,"post_id"?: string,"question"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_polls_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_polls_post_id_fkey"
      columns: ["post_id"]
isOneToOne: true
      referencedRelation: "community_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"community_posts": {
                  Row: {
                    "author_id": string | null,"author_is_staff": boolean,"author_name": string,"body": string,"created_at": string,"edited_at": string | null,"hidden_at": string | null,"hidden_by": string | null,"id": string,"organization_id": string,"pinned": boolean,"space_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_is_staff"?: boolean,"author_name": string,"body": string,"created_at"?: string,"edited_at"?: string | null,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"organization_id": string,"pinned"?: boolean,"space_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_is_staff"?: boolean,"author_name"?: string,"body"?: string,"created_at"?: string,"edited_at"?: string | null,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"organization_id"?: string,"pinned"?: boolean,"space_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_posts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_posts_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "community_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"community_profiles": {
                  Row: {
                    "accepted_rules_at": string,"created_at": string,"display_name": string,"organization_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_rules_at"?: string,"created_at"?: string,"display_name": string,"organization_id": string,"user_id": string
                  }
                  Update: {
                    "accepted_rules_at"?: string,"created_at"?: string,"display_name"?: string,"organization_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_profiles_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"community_reactions": {
                  Row: {
                    "created_at": string,"kind": string,"organization_id": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"kind": string,"organization_id": string,"post_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"kind"?: string,"organization_id"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_reactions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_reactions_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "community_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"community_reports": {
                  Row: {
                    "comment_id": string | null,"created_at": string,"id": string,"note": string | null,"organization_id": string,"post_id": string | null,"reason": string,"reporter_id": string | null,"resolved_at": string | null,"resolved_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "comment_id"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"organization_id": string,"post_id"?: string | null,"reason": string,"reporter_id"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null
                  }
                  Update: {
                    "comment_id"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"organization_id"?: string,"post_id"?: string | null,"reason"?: string,"reporter_id"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_reports_comment_id_fkey"
      columns: ["comment_id"]
isOneToOne: false
      referencedRelation: "community_comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_reports_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_reports_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "community_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"community_settings": {
                  Row: {
                    "organization_id": string,"rules": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"rules": string,"updated_at"?: string
                  }
                  Update: {
                    "organization_id"?: string,"rules"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"community_spaces": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"group_id": string | null,"id": string,"name": string,"organization_id": string,"posting": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"group_id"?: string | null,"id"?: string,"name": string,"organization_id": string,"posting"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"group_id"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"posting"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_spaces_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "client_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_spaces_organization_id_fkey"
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
                },"contact_requests": {
                  Row: {
                    "consent_at": string,"created_at": string,"email": string,"id": string,"message": string,"name": string,"status": string,"topic": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_at": string,"created_at"?: string,"email": string,"id"?: string,"message": string,"name": string,"status"?: string,"topic": string,"user_id"?: string | null
                  }
                  Update: {
                    "consent_at"?: string,"created_at"?: string,"email"?: string,"id"?: string,"message"?: string,"name"?: string,"status"?: string,"topic"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"contract_events": {
                  Row: {
                    "actor_id": string | null,"contract_id": string,"created_at": string,"details": NonNullable<Json>,"id": string,"kind": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"contract_id": string,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"kind": string,"organization_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"contract_id"?: string,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"kind"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contract_events_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "coaching_contracts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contract_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"contract_templates": {
                  Row: {
                    "archived_at": string | null,"body": string,"created_at": string,"id": string,"name": string,"organization_id": string,"reviewed_at": string | null,"reviewed_by": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"body": string,"created_at"?: string,"id"?: string,"name": string,"organization_id": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "contract_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"conversation_members": {
                  Row: {
                    "client_id": string | null,"conversation_id": string,"display_name": string,"joined_at": string,"left_at": string | null,"muted": boolean,"organization_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id"?: string | null,"conversation_id": string,"display_name": string,"joined_at"?: string,"left_at"?: string | null,"muted"?: boolean,"organization_id": string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "client_id"?: string | null,"conversation_id"?: string,"display_name"?: string,"joined_at"?: string,"left_at"?: string | null,"muted"?: boolean,"organization_id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_members_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_members_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"conversation_reads": {
                  Row: {
                    "conversation_id": string,"last_read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"last_read_at"?: string,"user_id": string
                  }
                  Update: {
                    "conversation_id"?: string,"last_read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_reads_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "archived_at": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": Database["public"]['Enums']["conversation_kind"],"last_message_at": string | null,"organization_id": string,"read_receipts": boolean,"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["conversation_kind"],"last_message_at"?: string | null,"organization_id": string,"read_receipts"?: boolean,"title"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["conversation_kind"],"last_message_at"?: string | null,"organization_id"?: string,"read_receipts"?: boolean,"title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"course_enrollments": {
                  Row: {
                    "access_until": string | null,"client_id": string,"completed_at": string | null,"course_id": string,"created_at": string,"granted_by": string | null,"id": string,"organization_id": string,"source": string,"started_at": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_until"?: string | null,"client_id": string,"completed_at"?: string | null,"course_id": string,"created_at"?: string,"granted_by"?: string | null,"id"?: string,"organization_id": string,"source": string,"started_at"?: string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "access_until"?: string | null,"client_id"?: string,"completed_at"?: string | null,"course_id"?: string,"created_at"?: string,"granted_by"?: string | null,"id"?: string,"organization_id"?: string,"source"?: string,"started_at"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_enrollments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_enrollments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_enrollments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"course_lessons": {
                  Row: {
                    "body": string | null,"course_id": string,"created_at": string,"id": string,"library_item_id": string | null,"module_id": string,"organization_id": string,"pass_percent": number,"position": number,"prerequisite_lesson_id": string | null,"quiz": Json | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"course_id": string,"created_at"?: string,"id"?: string,"library_item_id"?: string | null,"module_id": string,"organization_id": string,"pass_percent"?: number,"position"?: number,"prerequisite_lesson_id"?: string | null,"quiz"?: Json | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string | null,"course_id"?: string,"created_at"?: string,"id"?: string,"library_item_id"?: string | null,"module_id"?: string,"organization_id"?: string,"pass_percent"?: number,"position"?: number,"prerequisite_lesson_id"?: string | null,"quiz"?: Json | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_lessons_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_lessons_library_item_id_fkey"
      columns: ["library_item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_lessons_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "course_modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_lessons_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_lessons_prerequisite_lesson_id_fkey"
      columns: ["prerequisite_lesson_id"]
isOneToOne: false
      referencedRelation: "course_lessons"
      referencedColumns: ["id"]
    }
                  ]
                },"course_modules": {
                  Row: {
                    "course_id": string,"created_at": string,"id": string,"organization_id": string,"position": number,"title": string,"unlock_after_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"id"?: string,"organization_id": string,"position"?: number,"title": string,"unlock_after_days"?: number
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"position"?: number,"title"?: string,"unlock_after_days"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_modules_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_modules_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"course_progress": {
                  Row: {
                    "client_id": string,"completed_at": string | null,"enrollment_id": string,"lesson_id": string,"organization_id": string,"quiz_attempts": number,"quiz_score": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"completed_at"?: string | null,"enrollment_id": string,"lesson_id": string,"organization_id": string,"quiz_attempts"?: number,"quiz_score"?: number | null
                  }
                  Update: {
                    "client_id"?: string,"completed_at"?: string | null,"enrollment_id"?: string,"lesson_id"?: string,"organization_id"?: string,"quiz_attempts"?: number,"quiz_score"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_progress_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_progress_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "course_enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_progress_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "course_lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_progress_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"course_quiz_keys": {
                  Row: {
                    "answers": NonNullable<Json>,"lesson_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers": NonNullable<Json>,"lesson_id": string,"organization_id": string
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"lesson_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_quiz_keys_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: true
      referencedRelation: "course_lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "course_quiz_keys_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "access": string,"billing": string,"created_at": string,"created_by": string | null,"currency": string,"description": string | null,"duration_days": number | null,"id": string,"kind": string,"organization_id": string,"price_cents": number | null,"published_at": string | null,"status": string,"summary": string | null,"title": string,"updated_at": string,"workout_program_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access"?: string,"billing"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"duration_days"?: number | null,"id"?: string,"kind"?: string,"organization_id": string,"price_cents"?: number | null,"published_at"?: string | null,"status"?: string,"summary"?: string | null,"title": string,"updated_at"?: string,"workout_program_id"?: string | null
                  }
                  Update: {
                    "access"?: string,"billing"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"duration_days"?: number | null,"id"?: string,"kind"?: string,"organization_id"?: string,"price_cents"?: number | null,"published_at"?: string | null,"status"?: string,"summary"?: string | null,"title"?: string,"updated_at"?: string,"workout_program_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "courses_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "courses_workout_program_id_fkey"
      columns: ["workout_program_id"]
isOneToOne: false
      referencedRelation: "workout_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"craving_logs": {
                  Row: {
                    "after_intensity": number | null,"client_id": string,"id": string,"intensity": number,"kind": string,"logged_at": string,"organization_id": string,"outcome": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "after_intensity"?: number | null,"client_id": string,"id": string,"intensity": number,"kind": string,"logged_at"?: string,"organization_id": string,"outcome"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "after_intensity"?: number | null,"client_id"?: string,"id"?: string,"intensity"?: number,"kind"?: string,"logged_at"?: string,"organization_id"?: string,"outcome"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "craving_logs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "craving_logs_organization_id_fkey"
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
                },"cycle_entries": {
                  Row: {
                    "client_id": string,"created_at": string,"entry_date": string,"flow": string | null,"id": string,"notes": string | null,"organization_id": string,"symptoms": (string)[],"updated_at": string,"wellbeing": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"entry_date": string,"flow"?: string | null,"id"?: string,"notes"?: string | null,"organization_id": string,"symptoms"?: (string)[],"updated_at"?: string,"wellbeing"?: number | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"entry_date"?: string,"flow"?: string | null,"id"?: string,"notes"?: string | null,"organization_id"?: string,"symptoms"?: (string)[],"updated_at"?: string,"wellbeing"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cycle_entries_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cycle_entries_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"cycle_settings": {
                  Row: {
                    "adapt_nutrition": boolean,"adapt_training": boolean,"avg_cycle_length": number,"client_id": string,"cycle_type": string,"enabled_at": string,"last_period_start": string | null,"luteal_kcal": number,"organization_id": string,"period_length": number,"sync_consent_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adapt_nutrition"?: boolean,"adapt_training"?: boolean,"avg_cycle_length"?: number,"client_id": string,"cycle_type"?: string,"enabled_at"?: string,"last_period_start"?: string | null,"luteal_kcal"?: number,"organization_id": string,"period_length"?: number,"sync_consent_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "adapt_nutrition"?: boolean,"adapt_training"?: boolean,"avg_cycle_length"?: number,"client_id"?: string,"cycle_type"?: string,"enabled_at"?: string,"last_period_start"?: string | null,"luteal_kcal"?: number,"organization_id"?: string,"period_length"?: number,"sync_consent_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cycle_settings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cycle_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_checks": {
                  Row: {
                    "client_id": string,"created_at": string,"energy": number | null,"log_date": string,"mood": number | null,"organization_id": string,"sleep": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"energy"?: number | null,"log_date": string,"mood"?: number | null,"organization_id": string,"sleep"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"energy"?: number | null,"log_date"?: string,"mood"?: number | null,"organization_id"?: string,"sleep"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_checks_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "daily_checks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"demo_access_links": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"last_used_at": string | null,"revoked_at": string | null,"role": string,"short": boolean,"token_hash": string | null,"use_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"role": string,"short"?: boolean,"token_hash"?: string | null,"use_count"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"role"?: string,"short"?: boolean,"token_hash"?: string | null,"use_count"?: number
                  }
                  Relationships: [
                    
                  ]
                },"device_login_requests": {
                  Row: {
                    "agent": string,"approved_at": string | null,"code": string,"consumed_at": string | null,"created_at": string,"expires_at": string,"id": string,"secret_hash": string,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent"?: string,"approved_at"?: string | null,"code": string,"consumed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"secret_hash": string,"status"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "agent"?: string,"approved_at"?: string | null,"code"?: string,"consumed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"secret_hash"?: string,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"email_outbox": {
                  Row: {
                    "attempts": number,"body": string,"created_at": string,"id": string,"last_error": string | null,"locale": string | null,"next_attempt_at": string,"organization_id": string | null,"run_id": string | null,"sent_at": string | null,"status": string,"subject_key": string,"subject_params": NonNullable<Json>,"to_email": string | null,"to_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"body": string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"locale"?: string | null,"next_attempt_at"?: string,"organization_id"?: string | null,"run_id"?: string | null,"sent_at"?: string | null,"status"?: string,"subject_key": string,"subject_params"?: NonNullable<Json>,"to_email"?: string | null,"to_user_id"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"body"?: string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"locale"?: string | null,"next_attempt_at"?: string,"organization_id"?: string | null,"run_id"?: string | null,"sent_at"?: string | null,"status"?: string,"subject_key"?: string,"subject_params"?: NonNullable<Json>,"to_email"?: string | null,"to_user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_outbox_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_outbox_run_id_fkey"
      columns: ["run_id"]
isOneToOne: false
      referencedRelation: "automation_runs"
      referencedColumns: ["id"]
    }
                  ]
                },"email_templates": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"name": string,"organization_id": string,"purpose": string,"subject": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"name": string,"organization_id": string,"purpose"?: string,"subject": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"purpose"?: string,"subject"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"error_events": {
                  Row: {
                    "context": string | null,"created_at": string,"digest": string | null,"id": number,"kind": string,"method": string | null,"route": string
                  }
                  ComputedFields: never
                  Insert: {
                    "context"?: string | null,"created_at"?: string,"digest"?: string | null,"id"?: never,"kind": string,"method"?: string | null,"route": string
                  }
                  Update: {
                    "context"?: string | null,"created_at"?: string,"digest"?: string | null,"id"?: never,"kind"?: string,"method"?: string | null,"route"?: string
                  }
                  Relationships: [
                    
                  ]
                },"exercise_alternatives": {
                  Row: {
                    "alternative_id": string,"created_at": string,"exercise_id": string,"id": string,"organization_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alternative_id": string,"created_at"?: string,"exercise_id": string,"id"?: string,"organization_id"?: string | null
                  }
                  Update: {
                    "alternative_id"?: string,"created_at"?: string,"exercise_id"?: string,"id"?: string,"organization_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercise_alternatives_alternative_id_fkey"
      columns: ["alternative_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exercise_alternatives_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exercise_alternatives_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"exercise_media": {
                  Row: {
                    "created_at": string,"exercise_id": string,"id": string,"kind": string,"mime_type": string | null,"organization_id": string | null,"size_bytes": number | null,"sort_order": number,"status": string,"storage_path": string | null,"title": string | null,"uploaded_by": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exercise_id": string,"id"?: string,"kind": string,"mime_type"?: string | null,"organization_id"?: string | null,"size_bytes"?: number | null,"sort_order"?: number,"status"?: string,"storage_path"?: string | null,"title"?: string | null,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"exercise_id"?: string,"id"?: string,"kind"?: string,"mime_type"?: string | null,"organization_id"?: string | null,"size_bytes"?: number | null,"sort_order"?: number,"status"?: string,"storage_path"?: string | null,"title"?: string | null,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercise_media_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exercise_media_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"exercises": {
                  Row: {
                    "archived_at": string | null,"common_mistakes": (string)[],"common_mistakes_en": (string)[],"common_mistakes_tr": (string)[],"created_at": string,"created_by": string | null,"description": string | null,"description_en": string | null,"description_tr": string | null,"difficulty": number,"equipment": Database["public"]['Enums']["equipment_type"],"id": string,"instructions": (string)[],"instructions_en": (string)[],"instructions_tr": (string)[],"is_unilateral": boolean,"measure": Database["public"]['Enums']["exercise_measure"],"name_de": string,"name_en": string | null,"name_tr": string | null,"organization_id": string | null,"primary_muscle": Database["public"]['Enums']["muscle_group"],"secondary_muscles": (Database["public"]['Enums']["muscle_group"])[],"slug": string | null,"source": string,"tags": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"common_mistakes"?: (string)[],"common_mistakes_en"?: (string)[],"common_mistakes_tr"?: (string)[],"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"description_en"?: string | null,"description_tr"?: string | null,"difficulty"?: number,"equipment": Database["public"]['Enums']["equipment_type"],"id"?: string,"instructions"?: (string)[],"instructions_en"?: (string)[],"instructions_tr"?: (string)[],"is_unilateral"?: boolean,"measure"?: Database["public"]['Enums']["exercise_measure"],"name_de": string,"name_en"?: string | null,"name_tr"?: string | null,"organization_id"?: string | null,"primary_muscle": Database["public"]['Enums']["muscle_group"],"secondary_muscles"?: (Database["public"]['Enums']["muscle_group"])[],"slug"?: string | null,"source"?: string,"tags"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"common_mistakes"?: (string)[],"common_mistakes_en"?: (string)[],"common_mistakes_tr"?: (string)[],"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"description_en"?: string | null,"description_tr"?: string | null,"difficulty"?: number,"equipment"?: Database["public"]['Enums']["equipment_type"],"id"?: string,"instructions"?: (string)[],"instructions_en"?: (string)[],"instructions_tr"?: (string)[],"is_unilateral"?: boolean,"measure"?: Database["public"]['Enums']["exercise_measure"],"name_de"?: string,"name_en"?: string | null,"name_tr"?: string | null,"organization_id"?: string | null,"primary_muscle"?: Database["public"]['Enums']["muscle_group"],"secondary_muscles"?: (Database["public"]['Enums']["muscle_group"])[],"slug"?: string | null,"source"?: string,"tags"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercises_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"fasting_sessions": {
                  Row: {
                    "client_id": string,"created_at": string,"ended_at": string | null,"id": string,"organization_id": string,"started_at": string,"target_hours": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"ended_at"?: string | null,"id": string,"organization_id": string,"started_at": string,"target_hours": number
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"organization_id"?: string,"started_at"?: string,"target_hours"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "fasting_sessions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fasting_sessions_organization_id_fkey"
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
                },"feature_wish_votes": {
                  Row: {
                    "created_at": string,"user_id": string,"wish_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string,"wish_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string,"wish_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feature_wish_votes_wish_id_fkey"
      columns: ["wish_id"]
isOneToOne: false
      referencedRelation: "feature_wishes"
      referencedColumns: ["id"]
    }
                  ]
                },"feature_wishes": {
                  Row: {
                    "admin_note": string | null,"audience": string,"body": string | null,"created_at": string,"id": string,"status": string,"title": string,"updated_at": string,"user_id": string | null,"votes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"audience": string,"body"?: string | null,"created_at"?: string,"id": string,"status"?: string,"title": string,"updated_at"?: string,"user_id"?: string | null,"votes"?: number
                  }
                  Update: {
                    "admin_note"?: string | null,"audience"?: string,"body"?: string | null,"created_at"?: string,"id"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string | null,"votes"?: number
                  }
                  Relationships: [
                    
                  ]
                },"files": {
                  Row: {
                    "bucket": string,"client_id": string | null,"conversation_id": string | null,"created_at": string,"height": number | null,"id": string,"library_item_id": string | null,"mime_type": string,"organization_id": string,"path": string,"purpose": Database["public"]['Enums']["file_purpose"],"size_bytes": number,"status": string,"uploaded_by": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket"?: string,"client_id"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"height"?: number | null,"id": string,"library_item_id"?: string | null,"mime_type": string,"organization_id": string,"path": string,"purpose": Database["public"]['Enums']["file_purpose"],"size_bytes": number,"status"?: string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "bucket"?: string,"client_id"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"height"?: number | null,"id"?: string,"library_item_id"?: string | null,"mime_type"?: string,"organization_id"?: string,"path"?: string,"purpose"?: Database["public"]['Enums']["file_purpose"],"size_bytes"?: number,"status"?: string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "files_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "files_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "files_library_item_id_fkey"
      columns: ["library_item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "files_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"food_favorites": {
                  Row: {
                    "created_at": string,"food_id": string,"organization_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"food_id": string,"organization_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"food_id"?: string,"organization_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "food_favorites_food_id_fkey"
      columns: ["food_id"]
isOneToOne: false
      referencedRelation: "foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "food_favorites_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"foods": {
                  Row: {
                    "archived_at": string | null,"barcode": string | null,"brand": string | null,"carbs_g": number | null,"created_at": string,"created_by": string | null,"fat_g": number | null,"fiber_g": number | null,"id": string,"kcal": number | null,"micros": NonNullable<Json>,"name": string,"organization_id": string,"owner_client_id": string | null,"portions": NonNullable<Json>,"protein_g": number | null,"salt_g": number | null,"serving_label": string | null,"serving_size": number | null,"source": string,"source_ref": string | null,"source_retrieved_at": string | null,"sugar_g": number | null,"unit": Database["public"]['Enums']["food_unit"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"barcode"?: string | null,"brand"?: string | null,"carbs_g"?: number | null,"created_at"?: string,"created_by"?: string | null,"fat_g"?: number | null,"fiber_g"?: number | null,"id"?: string,"kcal"?: number | null,"micros"?: NonNullable<Json>,"name": string,"organization_id": string,"owner_client_id"?: string | null,"portions"?: NonNullable<Json>,"protein_g"?: number | null,"salt_g"?: number | null,"serving_label"?: string | null,"serving_size"?: number | null,"source"?: string,"source_ref"?: string | null,"source_retrieved_at"?: string | null,"sugar_g"?: number | null,"unit"?: Database["public"]['Enums']["food_unit"],"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"barcode"?: string | null,"brand"?: string | null,"carbs_g"?: number | null,"created_at"?: string,"created_by"?: string | null,"fat_g"?: number | null,"fiber_g"?: number | null,"id"?: string,"kcal"?: number | null,"micros"?: NonNullable<Json>,"name"?: string,"organization_id"?: string,"owner_client_id"?: string | null,"portions"?: NonNullable<Json>,"protein_g"?: number | null,"salt_g"?: number | null,"serving_label"?: string | null,"serving_size"?: number | null,"source"?: string,"source_ref"?: string | null,"source_retrieved_at"?: string | null,"sugar_g"?: number | null,"unit"?: Database["public"]['Enums']["food_unit"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "foods_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "foods_owner_client_id_fkey"
      columns: ["owner_client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"fridge_recipe_usage": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fridge_recipe_usage_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_contracts": {
                  Row: {
                    "client_id": string,"client_signature": string | null,"client_signed_at": string | null,"coach_signed_at": string,"coach_signed_by": string | null,"coach_signed_name": string | null,"created_at": string,"end_date": string | null,"goal": string,"id": string,"milestones": NonNullable<Json>,"organization_id": string,"start_date": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"client_signature"?: string | null,"client_signed_at"?: string | null,"coach_signed_at"?: string,"coach_signed_by"?: string | null,"coach_signed_name"?: string | null,"created_at"?: string,"end_date"?: string | null,"goal": string,"id": string,"milestones"?: NonNullable<Json>,"organization_id": string,"start_date": string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"client_signature"?: string | null,"client_signed_at"?: string | null,"coach_signed_at"?: string,"coach_signed_by"?: string | null,"coach_signed_name"?: string | null,"created_at"?: string,"end_date"?: string | null,"goal"?: string,"id"?: string,"milestones"?: NonNullable<Json>,"organization_id"?: string,"start_date"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_contracts_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goal_contracts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string | null,"id": string,"metric_key": string,"note": string | null,"organization_id": string,"start_date": string,"start_value": number | null,"status": string,"target_date": string | null,"target_value": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"metric_key": string,"note"?: string | null,"organization_id": string,"start_date": string,"start_value"?: number | null,"status"?: string,"target_date"?: string | null,"target_value": number,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"metric_key"?: string,"note"?: string | null,"organization_id"?: string,"start_date"?: string,"start_value"?: number | null,"status"?: string,"target_date"?: string | null,"target_value"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"group_events": {
                  Row: {
                    "cancelled_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"ends_at": string,"group_id": string,"id": string,"location": string | null,"organization_id": string,"starts_at": string,"title": string,"updated_at": string,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at": string,"group_id": string,"id"?: string,"location"?: string | null,"organization_id": string,"starts_at": string,"title": string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Update: {
                    "cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string,"group_id"?: string,"id"?: string,"location"?: string | null,"organization_id"?: string,"starts_at"?: string,"title"?: string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_events_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "client_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"habit_comments": {
                  Row: {
                    "author_id": string | null,"body": string,"client_id": string,"created_at": string,"habit_id": string,"id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"client_id": string,"created_at"?: string,"habit_id": string,"id"?: string,"organization_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"client_id"?: string,"created_at"?: string,"habit_id"?: string,"id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_comments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habit_comments_habit_id_fkey"
      columns: ["habit_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habit_comments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"habit_logs": {
                  Row: {
                    "client_id": string,"habit_id": string,"log_date": string,"note": string | null,"organization_id": string,"updated_at": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"habit_id": string,"log_date": string,"note"?: string | null,"organization_id": string,"updated_at"?: string,"value"?: number
                  }
                  Update: {
                    "client_id"?: string,"habit_id"?: string,"log_date"?: string,"note"?: string | null,"organization_id"?: string,"updated_at"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_logs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habit_logs_habit_id_fkey"
      columns: ["habit_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habit_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"habit_plans": {
                  Row: {
                    "after_habit_id": string | null,"client_id": string,"created_at": string,"cue": string | null,"habit_id": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "after_habit_id"?: string | null,"client_id": string,"created_at"?: string,"cue"?: string | null,"habit_id": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "after_habit_id"?: string | null,"client_id"?: string,"created_at"?: string,"cue"?: string | null,"habit_id"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_plans_after_habit_id_fkey"
      columns: ["after_habit_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habit_plans_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habit_plans_habit_id_fkey"
      columns: ["habit_id"]
isOneToOne: true
      referencedRelation: "habits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habit_plans_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"habits": {
                  Row: {
                    "archived_at": string | null,"client_id": string,"created_at": string,"created_by": string | null,"description": string | null,"end_date": string | null,"frequency": string,"id": string,"kind": string,"organization_id": string,"paused_at": string | null,"start_date": string,"streaks_enabled": boolean,"target_value": number | null,"times_per_week": number | null,"title": string,"unit": string | null,"updated_at": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"frequency"?: string,"id"?: string,"kind"?: string,"organization_id": string,"paused_at"?: string | null,"start_date": string,"streaks_enabled"?: boolean,"target_value"?: number | null,"times_per_week"?: number | null,"title": string,"unit"?: string | null,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "archived_at"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"frequency"?: string,"id"?: string,"kind"?: string,"organization_id"?: string,"paused_at"?: string | null,"start_date"?: string,"streaks_enabled"?: boolean,"target_value"?: number | null,"times_per_week"?: number | null,"title"?: string,"unit"?: string | null,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "habits_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "habits_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"health_shares": {
                  Row: {
                    "client_id": string,"created_at": string,"id": string,"member_id": string,"module": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"id"?: string,"member_id": string,"module": string,"organization_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"id"?: string,"member_id"?: string,"module"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "health_shares_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "health_shares_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "health_shares_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"import_job_items": {
                  Row: {
                    "job_id": string,"organization_id": string,"record_id": string,"record_table": string
                  }
                  ComputedFields: never
                  Insert: {
                    "job_id": string,"organization_id": string,"record_id": string,"record_table": string
                  }
                  Update: {
                    "job_id"?: string,"organization_id"?: string,"record_id"?: string,"record_table"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_job_items_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "import_job_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"import_jobs": {
                  Row: {
                    "created_at": string,"created_by": string | null,"entity": string,"error_report": NonNullable<Json>,"file_name": string,"format": string,"headers": (string)[],"id": string,"imported_at": string | null,"mapping": NonNullable<Json>,"organization_id": string,"purged_at": string | null,"row_count": number,"rows": NonNullable<Json>,"skip_duplicates": boolean,"stats": NonNullable<Json>,"status": string,"undone_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"entity": string,"error_report"?: NonNullable<Json>,"file_name": string,"format": string,"headers": (string)[],"id"?: string,"imported_at"?: string | null,"mapping"?: NonNullable<Json>,"organization_id": string,"purged_at"?: string | null,"row_count": number,"rows"?: NonNullable<Json>,"skip_duplicates"?: boolean,"stats"?: NonNullable<Json>,"status"?: string,"undone_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"entity"?: string,"error_report"?: NonNullable<Json>,"file_name"?: string,"format"?: string,"headers"?: (string)[],"id"?: string,"imported_at"?: string | null,"mapping"?: NonNullable<Json>,"organization_id"?: string,"purged_at"?: string | null,"row_count"?: number,"rows"?: NonNullable<Json>,"skip_duplicates"?: boolean,"stats"?: NonNullable<Json>,"status"?: string,"undone_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_jobs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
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
                },"invoice_corrections": {
                  Row: {
                    "client_id": string,"created_at": string,"currency": string,"document": NonNullable<Json>,"gross_cents": number,"id": string,"issued_at": string,"kind": Database["public"]['Enums']["invoice_correction_kind"],"net_cents": number,"number": string,"organization_id": string,"payment_id": string,"tax_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"currency": string,"document": NonNullable<Json>,"gross_cents": number,"id"?: string,"issued_at"?: string,"kind": Database["public"]['Enums']["invoice_correction_kind"],"net_cents": number,"number": string,"organization_id": string,"payment_id": string,"tax_cents": number
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"currency"?: string,"document"?: NonNullable<Json>,"gross_cents"?: number,"id"?: string,"issued_at"?: string,"kind"?: Database["public"]['Enums']["invoice_correction_kind"],"net_cents"?: number,"number"?: string,"organization_id"?: string,"payment_id"?: string,"tax_cents"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_corrections_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_corrections_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_corrections_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "coaching_payments"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_results": {
                  Row: {
                    "client_id": string,"created_at": string,"file_id": string | null,"id": string,"lab_name": string | null,"marker": string,"measured_on": string,"notes": string | null,"organization_id": string,"ref_high": number | null,"ref_low": number | null,"ref_text": string | null,"source": string,"unit": string | null,"updated_at": string,"value": number | null,"value_text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"file_id"?: string | null,"id"?: string,"lab_name"?: string | null,"marker": string,"measured_on": string,"notes"?: string | null,"organization_id": string,"ref_high"?: number | null,"ref_low"?: number | null,"ref_text"?: string | null,"source"?: string,"unit"?: string | null,"updated_at"?: string,"value"?: number | null,"value_text"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"file_id"?: string | null,"id"?: string,"lab_name"?: string | null,"marker"?: string,"measured_on"?: string,"notes"?: string | null,"organization_id"?: string,"ref_high"?: number | null,"ref_low"?: number | null,"ref_text"?: string | null,"source"?: string,"unit"?: string | null,"updated_at"?: string,"value"?: number | null,"value_text"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_results_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_results_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_results_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_activities": {
                  Row: {
                    "body": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": string,"lead_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"lead_id": string,"organization_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"lead_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_activities_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_activities_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_forms": {
                  Row: {
                    "booking_host_id": string | null,"booking_type_id": string | null,"created_at": string,"id": string,"intro": string | null,"is_active": boolean,"organization_id": string,"questions": NonNullable<Json>,"slug": string,"success_text": string | null,"title": string,"updated_at": string,"waitlist_only": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_host_id"?: string | null,"booking_type_id"?: string | null,"created_at"?: string,"id"?: string,"intro"?: string | null,"is_active"?: boolean,"organization_id": string,"questions"?: NonNullable<Json>,"slug": string,"success_text"?: string | null,"title": string,"updated_at"?: string,"waitlist_only"?: boolean
                  }
                  Update: {
                    "booking_host_id"?: string | null,"booking_type_id"?: string | null,"created_at"?: string,"id"?: string,"intro"?: string | null,"is_active"?: boolean,"organization_id"?: string,"questions"?: NonNullable<Json>,"slug"?: string,"success_text"?: string | null,"title"?: string,"updated_at"?: string,"waitlist_only"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_forms_booking_type_id_fkey"
      columns: ["booking_type_id"]
isOneToOne: false
      referencedRelation: "appointment_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_forms_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_quizzes": {
                  Row: {
                    "enabled": boolean,"headline": string | null,"intro": string | null,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"headline"?: string | null,"intro"?: string | null,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "enabled"?: boolean,"headline"?: string | null,"intro"?: string | null,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_quizzes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "answers": NonNullable<Json>,"assigned_user_id": string | null,"booking_token_expires_at": string | null,"booking_token_hash": string | null,"converted_client_id": string | null,"created_at": string,"created_by": string | null,"email": string | null,"first_name": string,"follow_up_at": string | null,"form_id": string | null,"id": string,"last_name": string,"organization_id": string,"package_id": string | null,"phone": string | null,"privacy_consent_at": string | null,"referral_code_id": string | null,"reward_given_at": string | null,"source": string,"status": Database["public"]['Enums']["lead_status"],"status_changed_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: NonNullable<Json>,"assigned_user_id"?: string | null,"booking_token_expires_at"?: string | null,"booking_token_hash"?: string | null,"converted_client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"first_name": string,"follow_up_at"?: string | null,"form_id"?: string | null,"id"?: string,"last_name"?: string,"organization_id": string,"package_id"?: string | null,"phone"?: string | null,"privacy_consent_at"?: string | null,"referral_code_id"?: string | null,"reward_given_at"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["lead_status"],"status_changed_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"assigned_user_id"?: string | null,"booking_token_expires_at"?: string | null,"booking_token_hash"?: string | null,"converted_client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"first_name"?: string,"follow_up_at"?: string | null,"form_id"?: string | null,"id"?: string,"last_name"?: string,"organization_id"?: string,"package_id"?: string | null,"phone"?: string | null,"privacy_consent_at"?: string | null,"referral_code_id"?: string | null,"reward_given_at"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["lead_status"],"status_changed_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_converted_client_id_fkey"
      columns: ["converted_client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_form_id_fkey"
      columns: ["form_id"]
isOneToOne: false
      referencedRelation: "lead_forms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_package_fk"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "coaching_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_referral_code_id_fkey"
      columns: ["referral_code_id"]
isOneToOne: false
      referencedRelation: "referral_codes"
      referencedColumns: ["id"]
    }
                  ]
                },"league_members": {
                  Row: {
                    "client_id": string,"group_no": number,"joined_at": string,"nickname": string,"organization_id": string,"pool_org": string | null,"tier": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"group_no"?: number,"joined_at"?: string,"nickname": string,"organization_id": string,"pool_org"?: string | null,"tier"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "client_id"?: string,"group_no"?: number,"joined_at"?: string,"nickname"?: string,"organization_id"?: string,"pool_org"?: string | null,"tier"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "league_members_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "league_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "league_members_pool_org_fkey"
      columns: ["pool_org"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"league_results": {
                  Row: {
                    "group_size": number,"outcome": string,"points": number,"rank": number,"tier": number,"user_id": string,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_size": number,"outcome": string,"points": number,"rank": number,"tier": number,"user_id": string,"week_start": string
                  }
                  Update: {
                    "group_size"?: number,"outcome"?: string,"points"?: number,"rank"?: number,"tier"?: number,"user_id"?: string,"week_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"league_weeks": {
                  Row: {
                    "processed_at": string,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "processed_at"?: string,"week_start": string
                  }
                  Update: {
                    "processed_at"?: string,"week_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"library_item_targets": {
                  Row: {
                    "available_from": string | null,"client_id": string | null,"course_enrollment_id": string | null,"group_id": string | null,"id": string,"item_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "available_from"?: string | null,"client_id"?: string | null,"course_enrollment_id"?: string | null,"group_id"?: string | null,"id"?: string,"item_id": string,"organization_id": string
                  }
                  Update: {
                    "available_from"?: string | null,"client_id"?: string | null,"course_enrollment_id"?: string | null,"group_id"?: string | null,"id"?: string,"item_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_item_targets_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_item_targets_course_enrollment_id_fkey"
      columns: ["course_enrollment_id"]
isOneToOne: false
      referencedRelation: "course_enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_item_targets_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "client_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_item_targets_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_item_targets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"library_item_versions": {
                  Row: {
                    "body": string | null,"changed_by": string | null,"created_at": string,"description": string | null,"file_id": string | null,"id": string,"item_id": string,"organization_id": string,"title": string,"url": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"changed_by"?: string | null,"created_at"?: string,"description"?: string | null,"file_id"?: string | null,"id"?: string,"item_id": string,"organization_id": string,"title": string,"url"?: string | null,"version": number
                  }
                  Update: {
                    "body"?: string | null,"changed_by"?: string | null,"created_at"?: string,"description"?: string | null,"file_id"?: string | null,"id"?: string,"item_id"?: string,"organization_id"?: string,"title"?: string,"url"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_item_versions_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_item_versions_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_item_versions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"library_items": {
                  Row: {
                    "audience": Database["public"]['Enums']["library_audience"],"available_from": string | null,"body": string | null,"category": string | null,"created_at": string,"created_by": string | null,"description": string | null,"file_id": string | null,"file_name": string | null,"id": string,"kind": Database["public"]['Enums']["library_kind"],"organization_id": string,"published_at": string | null,"require_ack": boolean,"status": Database["public"]['Enums']["library_status"],"tags": (string)[],"title": string,"updated_at": string,"url": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: Database["public"]['Enums']["library_audience"],"available_from"?: string | null,"body"?: string | null,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"file_id"?: string | null,"file_name"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["library_kind"],"organization_id": string,"published_at"?: string | null,"require_ack"?: boolean,"status"?: Database["public"]['Enums']["library_status"],"tags"?: (string)[],"title": string,"updated_at"?: string,"url"?: string | null,"version"?: number
                  }
                  Update: {
                    "audience"?: Database["public"]['Enums']["library_audience"],"available_from"?: string | null,"body"?: string | null,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"file_id"?: string | null,"file_name"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["library_kind"],"organization_id"?: string,"published_at"?: string | null,"require_ack"?: boolean,"status"?: Database["public"]['Enums']["library_status"],"tags"?: (string)[],"title"?: string,"updated_at"?: string,"url"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_items_file_fk"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"library_reads": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_version": number | null,"client_id": string,"first_read_at": string,"item_id": string,"organization_id": string,"read_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_version"?: number | null,"client_id": string,"first_read_at"?: string,"item_id": string,"organization_id": string,"read_at"?: string,"version": number
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_version"?: number | null,"client_id"?: string,"first_read_at"?: string,"item_id"?: string,"organization_id"?: string,"read_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_reads_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_reads_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_reads_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"live_pulse": {
                  Row: {
                    "bpm": number,"client_id": string,"ended_at": string | null,"measured_at": string,"organization_id": string,"started_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bpm": number,"client_id": string,"ended_at"?: string | null,"measured_at"?: string,"organization_id": string,"started_at"?: string | null
                  }
                  Update: {
                    "bpm"?: number,"client_id"?: string,"ended_at"?: string | null,"measured_at"?: string,"organization_id"?: string,"started_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_pulse_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_pulse_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"live_sessions": {
                  Row: {
                    "coach_user_id": string,"created_at": string,"finished_at": string | null,"group_id": string | null,"id": string,"notes": string | null,"organization_id": string,"started_at": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_user_id": string,"created_at"?: string,"finished_at"?: string | null,"group_id"?: string | null,"id"?: string,"notes"?: string | null,"organization_id": string,"started_at"?: string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "coach_user_id"?: string,"created_at"?: string,"finished_at"?: string | null,"group_id"?: string | null,"id"?: string,"notes"?: string | null,"organization_id"?: string,"started_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_sessions_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "client_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_sessions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"location_rooms": {
                  Row: {
                    "capacity": number | null,"created_at": string,"id": string,"location_id": string,"name": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"created_at"?: string,"id"?: string,"location_id": string,"name": string,"organization_id": string
                  }
                  Update: {
                    "capacity"?: number | null,"created_at"?: string,"id"?: string,"location_id"?: string,"name"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "location_rooms_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "location_rooms_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"location_staff": {
                  Row: {
                    "location_id": string,"member_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "location_id": string,"member_id": string,"organization_id": string
                  }
                  Update: {
                    "location_id"?: string,"member_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "location_staff_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "location_staff_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "location_staff_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"locations": {
                  Row: {
                    "address": string | null,"created_at": string,"id": string,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "locations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"machine_settings": {
                  Row: {
                    "client_id": string,"created_at": string,"exercise_id": string,"gym": string,"id": string,"organization_id": string,"settings": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"exercise_id": string,"gym"?: string,"id": string,"organization_id": string,"settings": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"exercise_id"?: string,"gym"?: string,"id"?: string,"organization_id"?: string,"settings"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "machine_settings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "machine_settings_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "machine_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_items": {
                  Row: {
                    "alternative_group": number | null,"amount": number,"food_id": string | null,"id": string,"meal_id": string,"notes": string | null,"organization_id": string,"recipe_id": string | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alternative_group"?: number | null,"amount": number,"food_id"?: string | null,"id"?: string,"meal_id": string,"notes"?: string | null,"organization_id": string,"recipe_id"?: string | null,"sort_order"?: number
                  }
                  Update: {
                    "alternative_group"?: number | null,"amount"?: number,"food_id"?: string | null,"id"?: string,"meal_id"?: string,"notes"?: string | null,"organization_id"?: string,"recipe_id"?: string | null,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_items_food_id_fkey"
      columns: ["food_id"]
isOneToOne: false
      referencedRelation: "foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_items_meal_id_fkey"
      columns: ["meal_id"]
isOneToOne: false
      referencedRelation: "meals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_items_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_photo_comments": {
                  Row: {
                    "author_id": string | null,"body": string,"client_id": string,"created_at": string,"id": string,"is_staff": boolean,"organization_id": string,"photo_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"client_id": string,"created_at"?: string,"id"?: string,"is_staff"?: boolean,"organization_id": string,"photo_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"is_staff"?: boolean,"organization_id"?: string,"photo_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_photo_comments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_photo_comments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_photo_comments_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "meal_photos"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_photos": {
                  Row: {
                    "client_id": string,"coach_commented_at": string | null,"created_at": string,"created_by": string | null,"file_id": string,"id": string,"log_date": string,"note": string | null,"organization_id": string,"slot": Database["public"]['Enums']["meal_slot"]
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"coach_commented_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_id": string,"id": string,"log_date": string,"note"?: string | null,"organization_id": string,"slot"?: Database["public"]['Enums']["meal_slot"]
                  }
                  Update: {
                    "client_id"?: string,"coach_commented_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_id"?: string,"id"?: string,"log_date"?: string,"note"?: string | null,"organization_id"?: string,"slot"?: Database["public"]['Enums']["meal_slot"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_photos_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_photos_file_id_fkey"
      columns: ["file_id"]
isOneToOne: true
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_photos_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"meals": {
                  Row: {
                    "day_id": string,"id": string,"name": string | null,"notes": string | null,"organization_id": string,"slot": Database["public"]['Enums']["meal_slot"],"sort_order": number,"time_hint": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "day_id": string,"id"?: string,"name"?: string | null,"notes"?: string | null,"organization_id": string,"slot"?: Database["public"]['Enums']["meal_slot"],"sort_order"?: number,"time_hint"?: string | null
                  }
                  Update: {
                    "day_id"?: string,"id"?: string,"name"?: string | null,"notes"?: string | null,"organization_id"?: string,"slot"?: Database["public"]['Enums']["meal_slot"],"sort_order"?: number,"time_hint"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "meals_day_id_fkey"
      columns: ["day_id"]
isOneToOne: false
      referencedRelation: "nutrition_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meals_organization_id_fkey"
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
                },"menu_scan_usage": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_scan_usage_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"message_broadcasts": {
                  Row: {
                    "audience": string,"body": string,"created_at": string,"created_by": string,"group_id": string | null,"id": string,"organization_id": string,"recipient_count": number,"scheduled_at": string,"sent_at": string | null,"skipped_count": number,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience": string,"body": string,"created_at"?: string,"created_by": string,"group_id"?: string | null,"id"?: string,"organization_id": string,"recipient_count"?: number,"scheduled_at"?: string,"sent_at"?: string | null,"skipped_count"?: number,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "audience"?: string,"body"?: string,"created_at"?: string,"created_by"?: string,"group_id"?: string | null,"id"?: string,"organization_id"?: string,"recipient_count"?: number,"scheduled_at"?: string,"sent_at"?: string | null,"skipped_count"?: number,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "message_broadcasts_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "client_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "message_broadcasts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"message_snippets": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"organization_id": string,"owner_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"organization_id": string,"owner_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"owner_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "message_snippets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string | null,"broadcast_id": string | null,"conversation_id": string,"created_at": string,"deleted_at": string | null,"edited_at": string | null,"file_id": string | null,"id": string,"kind": Database["public"]['Enums']["message_kind"],"link_id": string | null,"link_type": Database["public"]['Enums']["message_link_type"] | null,"organization_id": string,"reply_to_id": string | null,"sender_id": string | null,"system_key": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"broadcast_id"?: string | null,"conversation_id": string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"file_id"?: string | null,"id": string,"kind"?: Database["public"]['Enums']["message_kind"],"link_id"?: string | null,"link_type"?: Database["public"]['Enums']["message_link_type"] | null,"organization_id": string,"reply_to_id"?: string | null,"sender_id"?: string | null,"system_key"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"broadcast_id"?: string | null,"conversation_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"file_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["message_kind"],"link_id"?: string | null,"link_type"?: Database["public"]['Enums']["message_link_type"] | null,"organization_id"?: string,"reply_to_id"?: string | null,"sender_id"?: string | null,"system_key"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_broadcast_id_fkey"
      columns: ["broadcast_id"]
isOneToOne: false
      referencedRelation: "message_broadcasts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_file_fk"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_reply_to_id_fkey"
      columns: ["reply_to_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    }
                  ]
                },"messaging_settings": {
                  Row: {
                    "away_mode": string,"away_text": string | null,"business_hours": NonNullable<Json>,"organization_id": string,"reply_promise_hours": number | null,"updated_at": string,"welcome_enabled": boolean,"welcome_text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "away_mode"?: string,"away_text"?: string | null,"business_hours"?: NonNullable<Json>,"organization_id": string,"reply_promise_hours"?: number | null,"updated_at"?: string,"welcome_enabled"?: boolean,"welcome_text"?: string | null
                  }
                  Update: {
                    "away_mode"?: string,"away_text"?: string | null,"business_hours"?: NonNullable<Json>,"organization_id"?: string,"reply_promise_hours"?: number | null,"updated_at"?: string,"welcome_enabled"?: boolean,"welcome_text"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messaging_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"move_snack_settings": {
                  Row: {
                    "client_id": string,"created_at": string,"enabled": boolean,"every_min": number,"from_hour": number,"organization_id": string,"to_hour": number,"updated_at": string,"weekdays_only": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"enabled"?: boolean,"every_min"?: number,"from_hour"?: number,"organization_id": string,"to_hour"?: number,"updated_at"?: string,"weekdays_only"?: boolean
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"enabled"?: boolean,"every_min"?: number,"from_hour"?: number,"organization_id"?: string,"to_hour"?: number,"updated_at"?: string,"weekdays_only"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "move_snack_settings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "move_snack_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"newsletter_issues": {
                  Row: {
                    "month": string,"queued_at": string,"recipients": number,"releases": number
                  }
                  ComputedFields: never
                  Insert: {
                    "month": string,"queued_at"?: string,"recipients"?: number,"releases"?: number
                  }
                  Update: {
                    "month"?: string,"queued_at"?: string,"recipients"?: number,"releases"?: number
                  }
                  Relationships: [
                    
                  ]
                },"newsletter_settings": {
                  Row: {
                    "opt_out": boolean,"token": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "opt_out"?: boolean,"token"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "opt_out"?: boolean,"token"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_preferences": {
                  Row: {
                    "channels": NonNullable<Json>,"quiet_enabled": boolean,"quiet_end": string,"quiet_start": string,"timezone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channels"?: NonNullable<Json>,"quiet_enabled"?: boolean,"quiet_end"?: string,"quiet_start"?: string,"timezone"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "channels"?: NonNullable<Json>,"quiet_enabled"?: boolean,"quiet_end"?: string,"quiet_start"?: string,"timezone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "category": string,"created_at": string,"dedupe_key": string | null,"id": string,"link": string | null,"organization_id": string | null,"params": NonNullable<Json>,"read_at": string | null,"type_key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"organization_id"?: string | null,"params"?: NonNullable<Json>,"read_at"?: string | null,"type_key": string,"user_id": string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"organization_id"?: string | null,"params"?: NonNullable<Json>,"read_at"?: string | null,"type_key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrition_assignments": {
                  Row: {
                    "assigned_by": string | null,"client_id": string,"created_at": string,"end_date": string | null,"id": string,"organization_id": string,"plan_id": string,"start_date": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"client_id": string,"created_at"?: string,"end_date"?: string | null,"id"?: string,"organization_id": string,"plan_id": string,"start_date": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_by"?: string | null,"client_id"?: string,"created_at"?: string,"end_date"?: string | null,"id"?: string,"organization_id"?: string,"plan_id"?: string,"start_date"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_assignments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_assignments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_assignments_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "nutrition_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrition_days": {
                  Row: {
                    "carbs_target_g": number | null,"fat_target_g": number | null,"fiber_target_g": number | null,"id": string,"kcal_target": number | null,"kcal_tolerance_pct": number | null,"kind": string,"macro_tolerance_pct": number | null,"name": string,"notes": string | null,"organization_id": string,"protein_target_g": number | null,"sort_order": number,"version_id": string,"water_target_ml": number | null,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "carbs_target_g"?: number | null,"fat_target_g"?: number | null,"fiber_target_g"?: number | null,"id"?: string,"kcal_target"?: number | null,"kcal_tolerance_pct"?: number | null,"kind"?: string,"macro_tolerance_pct"?: number | null,"name": string,"notes"?: string | null,"organization_id": string,"protein_target_g"?: number | null,"sort_order"?: number,"version_id": string,"water_target_ml"?: number | null,"weekdays"?: (number)[]
                  }
                  Update: {
                    "carbs_target_g"?: number | null,"fat_target_g"?: number | null,"fiber_target_g"?: number | null,"id"?: string,"kcal_target"?: number | null,"kcal_tolerance_pct"?: number | null,"kind"?: string,"macro_tolerance_pct"?: number | null,"name"?: string,"notes"?: string | null,"organization_id"?: string,"protein_target_g"?: number | null,"sort_order"?: number,"version_id"?: string,"water_target_ml"?: number | null,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_days_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_days_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "nutrition_plan_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrition_feedback": {
                  Row: {
                    "author_id": string,"body": string,"client_id": string,"created_at": string,"id": string,"log_date": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"client_id": string,"created_at"?: string,"id"?: string,"log_date": string,"organization_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"log_date"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_feedback_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_feedback_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrition_logs": {
                  Row: {
                    "amount": number,"carbs_g": number | null,"client_id": string,"created_at": string,"fat_g": number | null,"fiber_g": number | null,"food_id": string | null,"id": string,"kcal": number | null,"log_date": string,"name": string,"note": string | null,"organization_id": string,"portion_label": string | null,"protein_g": number | null,"recipe_id": string | null,"slot": Database["public"]['Enums']["meal_slot"],"unit": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"carbs_g"?: number | null,"client_id": string,"created_at"?: string,"fat_g"?: number | null,"fiber_g"?: number | null,"food_id"?: string | null,"id": string,"kcal"?: number | null,"log_date": string,"name": string,"note"?: string | null,"organization_id": string,"portion_label"?: string | null,"protein_g"?: number | null,"recipe_id"?: string | null,"slot"?: Database["public"]['Enums']["meal_slot"],"unit"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"carbs_g"?: number | null,"client_id"?: string,"created_at"?: string,"fat_g"?: number | null,"fiber_g"?: number | null,"food_id"?: string | null,"id"?: string,"kcal"?: number | null,"log_date"?: string,"name"?: string,"note"?: string | null,"organization_id"?: string,"portion_label"?: string | null,"protein_g"?: number | null,"recipe_id"?: string | null,"slot"?: Database["public"]['Enums']["meal_slot"],"unit"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_logs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_logs_food_id_fkey"
      columns: ["food_id"]
isOneToOne: false
      referencedRelation: "foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_logs_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrition_plan_versions": {
                  Row: {
                    "change_note": string | null,"created_at": string,"created_by": string | null,"effective_from": string | null,"id": string,"organization_id": string,"plan_id": string,"published_at": string | null,"status": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "change_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_from"?: string | null,"id"?: string,"organization_id": string,"plan_id": string,"published_at"?: string | null,"status"?: string,"version": number
                  }
                  Update: {
                    "change_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_from"?: string | null,"id"?: string,"organization_id"?: string,"plan_id"?: string,"published_at"?: string | null,"status"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_plan_versions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_plan_versions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "nutrition_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrition_plans": {
                  Row: {
                    "archived_at": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"derived_from": string | null,"description": string | null,"id": string,"is_template": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"derived_from"?: string | null,"description"?: string | null,"id"?: string,"is_template"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"derived_from"?: string | null,"description"?: string | null,"id"?: string,"is_template"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_plans_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_plans_derived_from_fkey"
      columns: ["derived_from"]
isOneToOne: false
      referencedRelation: "nutrition_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_plans_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrition_target_suggestions": {
                  Row: {
                    "applied_kcal": number | null,"avg_intake_kcal": number | null,"client_id": string,"created_at": string,"current_kcal": number | null,"decided_at": string | null,"decided_by": string | null,"estimated_tdee_kcal": number | null,"id": string,"logged_days": number,"organization_id": string,"reason": string | null,"status": string,"suggested_kcal": number | null,"week_start": string,"weekly_rate_kg": number,"weigh_ins": number,"weight_trend_kg_week": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_kcal"?: number | null,"avg_intake_kcal"?: number | null,"client_id": string,"created_at"?: string,"current_kcal"?: number | null,"decided_at"?: string | null,"decided_by"?: string | null,"estimated_tdee_kcal"?: number | null,"id"?: string,"logged_days"?: number,"organization_id": string,"reason"?: string | null,"status"?: string,"suggested_kcal"?: number | null,"week_start": string,"weekly_rate_kg"?: number,"weigh_ins"?: number,"weight_trend_kg_week"?: number | null
                  }
                  Update: {
                    "applied_kcal"?: number | null,"avg_intake_kcal"?: number | null,"client_id"?: string,"created_at"?: string,"current_kcal"?: number | null,"decided_at"?: string | null,"decided_by"?: string | null,"estimated_tdee_kcal"?: number | null,"id"?: string,"logged_days"?: number,"organization_id"?: string,"reason"?: string | null,"status"?: string,"suggested_kcal"?: number | null,"week_start"?: string,"weekly_rate_kg"?: number,"weigh_ins"?: number,"weight_trend_kg_week"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_target_suggestions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nutrition_target_suggestions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_forms": {
                  Row: {
                    "ask_restrictions": boolean,"enabled": boolean,"intro": string | null,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ask_restrictions"?: boolean,"enabled"?: boolean,"intro"?: string | null,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "ask_restrictions"?: boolean,"enabled"?: boolean,"intro"?: string | null,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_forms_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_responses": {
                  Row: {
                    "available_times": string | null,"client_id": string,"equipment": string | null,"experience": string,"facilities": (string)[],"goals": string,"health_consent_at": string | null,"id": string,"nutrition_preferences": string | null,"organization_id": string,"restrictions": string | null,"submitted_at": string,"training_days": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "available_times"?: string | null,"client_id": string,"equipment"?: string | null,"experience": string,"facilities"?: (string)[],"goals": string,"health_consent_at"?: string | null,"id"?: string,"nutrition_preferences"?: string | null,"organization_id": string,"restrictions"?: string | null,"submitted_at"?: string,"training_days"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "available_times"?: string | null,"client_id"?: string,"equipment"?: string | null,"experience"?: string,"facilities"?: (string)[],"goals"?: string,"health_consent_at"?: string | null,"id"?: string,"nutrition_preferences"?: string | null,"organization_id"?: string,"restrictions"?: string | null,"submitted_at"?: string,"training_days"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_responses_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_responses_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_addons": {
                  Row: {
                    "addon_id": string,"created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"note": string | null,"organization_id": string,"quantity": number,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "addon_id": string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"note"?: string | null,"organization_id": string,"quantity"?: number,"starts_at"?: string
                  }
                  Update: {
                    "addon_id"?: string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"note"?: string | null,"organization_id"?: string,"quantity"?: number,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_addons_addon_id_fkey"
      columns: ["addon_id"]
isOneToOne: false
      referencedRelation: "plan_addons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_addons_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_ai_settings": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"chat_replies_enabled": boolean,"dictation_mode": string,"enabled": boolean,"lab_import_enabled": boolean,"organization_id": string,"plan_draft_enabled": boolean,"terms_version": number,"voice_checkin_enabled": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"chat_replies_enabled"?: boolean,"dictation_mode"?: string,"enabled"?: boolean,"lab_import_enabled"?: boolean,"organization_id": string,"plan_draft_enabled"?: boolean,"terms_version"?: number,"voice_checkin_enabled"?: boolean
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"chat_replies_enabled"?: boolean,"dictation_mode"?: string,"enabled"?: boolean,"lab_import_enabled"?: boolean,"organization_id"?: string,"plan_draft_enabled"?: boolean,"terms_version"?: number,"voice_checkin_enabled"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_ai_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_entitlement_overrides": {
                  Row: {
                    "ai_requests_month": number | null,"api_requests_day": number | null,"extra_features": (string)[],"max_active_clients": number | null,"max_staff": number | null,"note": string | null,"organization_id": string,"storage_mb": number | null,"updated_at": string,"video_storage_mb": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_requests_month"?: number | null,"api_requests_day"?: number | null,"extra_features"?: (string)[],"max_active_clients"?: number | null,"max_staff"?: number | null,"note"?: string | null,"organization_id": string,"storage_mb"?: number | null,"updated_at"?: string,"video_storage_mb"?: number | null
                  }
                  Update: {
                    "ai_requests_month"?: number | null,"api_requests_day"?: number | null,"extra_features"?: (string)[],"max_active_clients"?: number | null,"max_staff"?: number | null,"note"?: string | null,"organization_id"?: string,"storage_mb"?: number | null,"updated_at"?: string,"video_storage_mb"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_entitlement_overrides_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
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
                },"organization_price_assignments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"note": string | null,"organization_id": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"note"?: string | null,"organization_id": string,"variant_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"note"?: string | null,"organization_id"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_price_assignments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_price_assignments_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "plan_price_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "accent_color": string | null,"address_line1": string | null,"app_icon_path": string | null,"app_name": string | null,"city": string | null,"country": string | null,"created_at": string,"created_by": string | null,"currency": string,"custom_domain": string | null,"custom_domain_verified_at": string | null,"focus_areas": (string)[],"id": string,"is_demo": boolean,"kind": string,"legal_name": string | null,"locale": string,"logo_path": string | null,"name": string,"onboarding_completed_at": string | null,"onboarding_progress": NonNullable<Json>,"postal_code": string | null,"slug": string,"status": Database["public"]['Enums']["org_status"],"timezone": string,"updated_at": string,"vat_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_color"?: string | null,"address_line1"?: string | null,"app_icon_path"?: string | null,"app_name"?: string | null,"city"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"custom_domain"?: string | null,"custom_domain_verified_at"?: string | null,"focus_areas"?: (string)[],"id"?: string,"is_demo"?: boolean,"kind"?: string,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name": string,"onboarding_completed_at"?: string | null,"onboarding_progress"?: NonNullable<Json>,"postal_code"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["org_status"],"timezone"?: string,"updated_at"?: string,"vat_id"?: string | null
                  }
                  Update: {
                    "accent_color"?: string | null,"address_line1"?: string | null,"app_icon_path"?: string | null,"app_name"?: string | null,"city"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"custom_domain"?: string | null,"custom_domain_verified_at"?: string | null,"focus_areas"?: (string)[],"id"?: string,"is_demo"?: boolean,"kind"?: string,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name"?: string,"onboarding_completed_at"?: string | null,"onboarding_progress"?: NonNullable<Json>,"postal_code"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["org_status"],"timezone"?: string,"updated_at"?: string,"vat_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"package_bookings": {
                  Row: {
                    "adult_confirmed": boolean,"amount_cents": number,"billing": Database["public"]['Enums']["billing_interval"],"browser_secret_hash": string,"client_id": string | null,"contract_body": string,"contract_id": string | null,"contract_sha256": string,"created_at": string,"currency": string,"early_start_requested": boolean,"email": string,"error": string | null,"first_name": string,"id": string,"invitation_sent": boolean,"last_name": string,"locale": string,"organization_id": string,"package_id": string | null,"package_name": string,"paid_at": string | null,"payment_id": string | null,"phone": string | null,"privacy_consent_at": string,"provisioned_at": string | null,"status": string,"stripe_checkout_session_id": string | null,"stripe_subscription_id": string | null,"terms_accepted_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adult_confirmed": boolean,"amount_cents": number,"billing": Database["public"]['Enums']["billing_interval"],"browser_secret_hash": string,"client_id"?: string | null,"contract_body": string,"contract_id"?: string | null,"contract_sha256": string,"created_at"?: string,"currency": string,"early_start_requested"?: boolean,"email": string,"error"?: string | null,"first_name": string,"id"?: string,"invitation_sent"?: boolean,"last_name"?: string,"locale"?: string,"organization_id": string,"package_id"?: string | null,"package_name": string,"paid_at"?: string | null,"payment_id"?: string | null,"phone"?: string | null,"privacy_consent_at": string,"provisioned_at"?: string | null,"status"?: string,"stripe_checkout_session_id"?: string | null,"stripe_subscription_id"?: string | null,"terms_accepted_at": string,"updated_at"?: string
                  }
                  Update: {
                    "adult_confirmed"?: boolean,"amount_cents"?: number,"billing"?: Database["public"]['Enums']["billing_interval"],"browser_secret_hash"?: string,"client_id"?: string | null,"contract_body"?: string,"contract_id"?: string | null,"contract_sha256"?: string,"created_at"?: string,"currency"?: string,"early_start_requested"?: boolean,"email"?: string,"error"?: string | null,"first_name"?: string,"id"?: string,"invitation_sent"?: boolean,"last_name"?: string,"locale"?: string,"organization_id"?: string,"package_id"?: string | null,"package_name"?: string,"paid_at"?: string | null,"payment_id"?: string | null,"phone"?: string | null,"privacy_consent_at"?: string,"provisioned_at"?: string | null,"status"?: string,"stripe_checkout_session_id"?: string | null,"stripe_subscription_id"?: string | null,"terms_accepted_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "package_bookings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_bookings_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "coaching_contracts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_bookings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_bookings_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "coaching_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_bookings_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "coaching_payments"
      referencedColumns: ["id"]
    }
                  ]
                },"pantry_items": {
                  Row: {
                    "best_before": string | null,"client_id": string,"created_at": string,"id": string,"name": string,"organization_id": string,"quantity": number | null,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_before"?: string | null,"client_id": string,"created_at"?: string,"id": string,"name": string,"organization_id": string,"quantity"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "best_before"?: string | null,"client_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"quantity"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pantry_items_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pantry_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"partner_invites": {
                  Row: {
                    "code": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"partner_payouts": {
                  Row: {
                    "amount_cents": number,"created_by": string | null,"id": string,"month": string,"note": string | null,"paid_at": string,"partner_user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_by"?: string | null,"id"?: string,"month": string,"note"?: string | null,"paid_at"?: string,"partner_user_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"created_by"?: string | null,"id"?: string,"month"?: string,"note"?: string | null,"paid_at"?: string,"partner_user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"payment_accounts": {
                  Row: {
                    "charges_enabled": boolean,"created_at": string,"details_submitted": boolean,"livemode": boolean,"organization_id": string,"payouts_enabled": boolean,"stripe_account_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "charges_enabled"?: boolean,"created_at"?: string,"details_submitted"?: boolean,"livemode"?: boolean,"organization_id": string,"payouts_enabled"?: boolean,"stripe_account_id": string,"updated_at"?: string
                  }
                  Update: {
                    "charges_enabled"?: boolean,"created_at"?: string,"details_submitted"?: boolean,"livemode"?: boolean,"organization_id"?: string,"payouts_enabled"?: boolean,"stripe_account_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_accounts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_settings": {
                  Row: {
                    "account_holder": string | null,"bank_name": string | null,"bic": string | null,"correction_prefix": string,"created_at": string,"datev_account_length": number,"datev_bank_account": number | null,"datev_chart": string,"datev_client_number": number | null,"datev_consultant_number": number | null,"datev_debtor_account": number | null,"datev_fiscal_year_start": number,"datev_revenue_account": number | null,"datev_stripe_account": number | null,"iban": string | null,"invoice_footer": string | null,"invoice_prefix": string,"next_correction_number": number,"next_invoice_number": number,"organization_id": string,"payment_terms_days": number,"tax_mode": string,"tax_number": string | null,"tax_rate_bps": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_holder"?: string | null,"bank_name"?: string | null,"bic"?: string | null,"correction_prefix"?: string,"created_at"?: string,"datev_account_length"?: number,"datev_bank_account"?: number | null,"datev_chart"?: string,"datev_client_number"?: number | null,"datev_consultant_number"?: number | null,"datev_debtor_account"?: number | null,"datev_fiscal_year_start"?: number,"datev_revenue_account"?: number | null,"datev_stripe_account"?: number | null,"iban"?: string | null,"invoice_footer"?: string | null,"invoice_prefix"?: string,"next_correction_number"?: number,"next_invoice_number"?: number,"organization_id": string,"payment_terms_days"?: number,"tax_mode"?: string,"tax_number"?: string | null,"tax_rate_bps"?: number,"updated_at"?: string
                  }
                  Update: {
                    "account_holder"?: string | null,"bank_name"?: string | null,"bic"?: string | null,"correction_prefix"?: string,"created_at"?: string,"datev_account_length"?: number,"datev_bank_account"?: number | null,"datev_chart"?: string,"datev_client_number"?: number | null,"datev_consultant_number"?: number | null,"datev_debtor_account"?: number | null,"datev_fiscal_year_start"?: number,"datev_revenue_account"?: number | null,"datev_stripe_account"?: number | null,"iban"?: string | null,"invoice_footer"?: string | null,"invoice_prefix"?: string,"next_correction_number"?: number,"next_invoice_number"?: number,"organization_id"?: string,"payment_terms_days"?: number,"tax_mode"?: string,"tax_number"?: string | null,"tax_rate_bps"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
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
                },"personal_records": {
                  Row: {
                    "achieved_at": string,"client_id": string,"exercise_id": string,"kind": string,"organization_id": string,"reps": number | null,"set_id": string | null,"value": number,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "achieved_at": string,"client_id": string,"exercise_id": string,"kind": string,"organization_id": string,"reps"?: number | null,"set_id"?: string | null,"value": number,"weight_kg"?: number | null
                  }
                  Update: {
                    "achieved_at"?: string,"client_id"?: string,"exercise_id"?: string,"kind"?: string,"organization_id"?: string,"reps"?: number | null,"set_id"?: string | null,"value"?: number,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "personal_records_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_set_id_fkey"
      columns: ["set_id"]
isOneToOne: false
      referencedRelation: "workout_sets"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_addons": {
                  Row: {
                    "amount_cents": number | null,"archived_at": string | null,"created_at": string,"description": string | null,"extra_active_clients": number,"extra_ai_requests_month": number,"extra_api_requests_day": number,"extra_staff": number,"extra_storage_mb": number,"extra_video_storage_mb": number,"features": (string)[],"id": string,"interval": string,"key": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"extra_active_clients"?: number,"extra_ai_requests_month"?: number,"extra_api_requests_day"?: number,"extra_staff"?: number,"extra_storage_mb"?: number,"extra_video_storage_mb"?: number,"features"?: (string)[],"id"?: string,"interval"?: string,"key": string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number | null,"archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"extra_active_clients"?: number,"extra_ai_requests_month"?: number,"extra_api_requests_day"?: number,"extra_staff"?: number,"extra_storage_mb"?: number,"extra_video_storage_mb"?: number,"features"?: (string)[],"id"?: string,"interval"?: string,"key"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"plan_price_variants": {
                  Row: {
                    "amount_cents": number | null,"created_at": string,"currency": string,"ends_at": string | null,"id": string,"interval": Database["public"]['Enums']["plan_interval"],"is_active": boolean,"kind": string,"label": string,"note": string | null,"plan_id": string,"starts_at": string | null,"stripe_price_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"created_at"?: string,"currency"?: string,"ends_at"?: string | null,"id"?: string,"interval": Database["public"]['Enums']["plan_interval"],"is_active"?: boolean,"kind": string,"label": string,"note"?: string | null,"plan_id": string,"starts_at"?: string | null,"stripe_price_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number | null,"created_at"?: string,"currency"?: string,"ends_at"?: string | null,"id"?: string,"interval"?: Database["public"]['Enums']["plan_interval"],"is_active"?: boolean,"kind"?: string,"label"?: string,"note"?: string | null,"plan_id"?: string,"starts_at"?: string | null,"stripe_price_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_price_variants_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "subscription_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_prices": {
                  Row: {
                    "amount_cents": number | null,"created_at": string,"currency": string,"id": string,"interval": Database["public"]['Enums']["plan_interval"],"is_active": boolean,"plan_id": string,"stripe_price_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"created_at"?: string,"currency"?: string,"id"?: string,"interval": Database["public"]['Enums']["plan_interval"],"is_active"?: boolean,"plan_id": string,"stripe_price_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number | null,"created_at"?: string,"currency"?: string,"id"?: string,"interval"?: Database["public"]['Enums']["plan_interval"],"is_active"?: boolean,"plan_id"?: string,"stripe_price_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_prices_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "subscription_plans"
      referencedColumns: ["id"]
    }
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
                },"platform_referral_codes": {
                  Row: {
                    "code": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_referrals": {
                  Row: {
                    "created_at": string,"id": string,"ineligible_reason": string | null,"qualified_at": string | null,"referred_org_id": string | null,"referred_user_id": string,"referrer_user_id": string,"reward_cents": number | null,"reward_currency": string | null,"reward_org_id": string | null,"rewarded_at": string | null,"status": string,"stripe_balance_txn": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"ineligible_reason"?: string | null,"qualified_at"?: string | null,"referred_org_id"?: string | null,"referred_user_id": string,"referrer_user_id": string,"reward_cents"?: number | null,"reward_currency"?: string | null,"reward_org_id"?: string | null,"rewarded_at"?: string | null,"status"?: string,"stripe_balance_txn"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"ineligible_reason"?: string | null,"qualified_at"?: string | null,"referred_org_id"?: string | null,"referred_user_id"?: string,"referrer_user_id"?: string,"reward_cents"?: number | null,"reward_currency"?: string | null,"reward_org_id"?: string | null,"rewarded_at"?: string | null,"status"?: string,"stripe_balance_txn"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_referrals_referred_org_id_fkey"
      columns: ["referred_org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_referrals_reward_org_id_fkey"
      columns: ["reward_org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"posture_checks": {
                  Row: {
                    "client_id": string,"created_at": string,"head_forward": number | null,"head_shift": number | null,"hip_tilt": number | null,"id": string,"organization_id": string,"score": number,"shoulder_forward": number | null,"shoulder_tilt": number | null,"view": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"head_forward"?: number | null,"head_shift"?: number | null,"hip_tilt"?: number | null,"id": string,"organization_id": string,"score": number,"shoulder_forward"?: number | null,"shoulder_tilt"?: number | null,"view": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"head_forward"?: number | null,"head_shift"?: number | null,"hip_tilt"?: number | null,"id"?: string,"organization_id"?: string,"score"?: number,"shoulder_forward"?: number | null,"shoulder_tilt"?: number | null,"view"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "posture_checks_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posture_checks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"pregnancy_profiles": {
                  Row: {
                    "client_id": string,"created_at": string,"due_date": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"due_date": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"due_date"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pregnancy_profiles_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pregnancy_profiles_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"privacy_deadline_notices": {
                  Row: {
                    "created_at": string,"request_id": string,"stage": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"request_id": string,"stage": string
                  }
                  Update: {
                    "created_at"?: string,"request_id"?: string,"stage"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "privacy_deadline_notices_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "privacy_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"privacy_requests": {
                  Row: {
                    "account_deleted_at": string | null,"client_id": string | null,"completed_at": string | null,"created_at": string,"id": string,"kind": string,"note": string | null,"organization_id": string | null,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_deleted_at"?: string | null,"client_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"note"?: string | null,"organization_id"?: string | null,"status"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "account_deleted_at"?: string | null,"client_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"note"?: string | null,"organization_id"?: string | null,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "privacy_requests_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "privacy_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "account_locked_at": string | null,"account_type": string | null,"avatar_path": string | null,"client_nav_order": (string)[] | null,"created_at": string,"dashboard_widgets": (string)[] | null,"display_name": string | null,"full_name": string,"id": string,"is_adult_confirmed": boolean,"locale": string,"nav_order": (string)[] | null,"public_code": string,"theme": string,"timezone": string,"tours_seen": (string)[],"unit_system": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_locked_at"?: string | null,"account_type"?: string | null,"avatar_path"?: string | null,"client_nav_order"?: (string)[] | null,"created_at"?: string,"dashboard_widgets"?: (string)[] | null,"display_name"?: string | null,"full_name"?: string,"id": string,"is_adult_confirmed"?: boolean,"locale"?: string,"nav_order"?: (string)[] | null,"public_code": string,"theme"?: string,"timezone"?: string,"tours_seen"?: (string)[],"unit_system"?: string,"updated_at"?: string
                  }
                  Update: {
                    "account_locked_at"?: string | null,"account_type"?: string | null,"avatar_path"?: string | null,"client_nav_order"?: (string)[] | null,"created_at"?: string,"dashboard_widgets"?: (string)[] | null,"display_name"?: string | null,"full_name"?: string,"id"?: string,"is_adult_confirmed"?: boolean,"locale"?: string,"nav_order"?: (string)[] | null,"public_code"?: string,"theme"?: string,"timezone"?: string,"tours_seen"?: (string)[],"unit_system"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"program_assignments": {
                  Row: {
                    "assigned_by": string | null,"client_id": string,"created_at": string,"end_date": string | null,"id": string,"organization_id": string,"program_id": string,"repeat": boolean,"start_date": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"client_id": string,"created_at"?: string,"end_date"?: string | null,"id"?: string,"organization_id": string,"program_id": string,"repeat"?: boolean,"start_date": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_by"?: string | null,"client_id"?: string,"created_at"?: string,"end_date"?: string | null,"id"?: string,"organization_id"?: string,"program_id"?: string,"repeat"?: boolean,"start_date"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_assignments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_assignments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_assignments_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "workout_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"progress_metric_definitions": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"higher_is_better": boolean | null,"id": string,"key": string,"label": string,"organization_id": string,"unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"higher_is_better"?: boolean | null,"id"?: string,"key": string,"label": string,"organization_id": string,"unit"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"higher_is_better"?: boolean | null,"id"?: string,"key"?: string,"label"?: string,"organization_id"?: string,"unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "progress_metric_definitions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"progress_photos": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string | null,"custom_label": string | null,"file_id": string,"id": string,"organization_id": string,"publication_consent_at": string | null,"taken_on": string,"view": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string | null,"custom_label"?: string | null,"file_id": string,"id"?: string,"organization_id": string,"publication_consent_at"?: string | null,"taken_on": string,"view": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string | null,"custom_label"?: string | null,"file_id"?: string,"id"?: string,"organization_id"?: string,"publication_consent_at"?: string | null,"taken_on"?: string,"view"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "progress_photos_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "progress_photos_file_id_fkey"
      columns: ["file_id"]
isOneToOne: true
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "progress_photos_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"progress_share_links": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string,"display_name": string,"expires_at": string | null,"id": string,"label": string,"last_viewed_at": string | null,"organization_id": string,"revoked_at": string | null,"show_activities": boolean,"show_streak": boolean,"show_weight": boolean,"show_workouts": boolean,"token_hash": string,"view_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by": string,"display_name"?: string,"expires_at"?: string | null,"id"?: string,"label": string,"last_viewed_at"?: string | null,"organization_id": string,"revoked_at"?: string | null,"show_activities"?: boolean,"show_streak"?: boolean,"show_weight"?: boolean,"show_workouts"?: boolean,"token_hash": string,"view_count"?: number
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string,"display_name"?: string,"expires_at"?: string | null,"id"?: string,"label"?: string,"last_viewed_at"?: string | null,"organization_id"?: string,"revoked_at"?: string | null,"show_activities"?: boolean,"show_streak"?: boolean,"show_weight"?: boolean,"show_workouts"?: boolean,"token_hash"?: string,"view_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "progress_share_links_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "progress_share_links_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"progression_rules": {
                  Row: {
                    "client_id": string | null,"created_at": string,"deload_percent": number,"id": string,"increment_kg": number,"method": string,"organization_id": string,"plateau_sessions": number,"rep_step": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id"?: string | null,"created_at"?: string,"deload_percent"?: number,"id"?: string,"increment_kg"?: number,"method"?: string,"organization_id": string,"plateau_sessions"?: number,"rep_step"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "client_id"?: string | null,"created_at"?: string,"deload_percent"?: number,"id"?: string,"increment_kg"?: number,"method"?: string,"organization_id"?: string,"plateau_sessions"?: number,"rep_step"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "progression_rules_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "progression_rules_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"promo_code_redemptions": {
                  Row: {
                    "amount_discount_cents": number,"created_at": string,"id": string,"organization_id": string,"promo_code_id": string,"stripe_checkout_session_id": string,"stripe_subscription_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_discount_cents"?: number,"created_at"?: string,"id"?: string,"organization_id": string,"promo_code_id": string,"stripe_checkout_session_id": string,"stripe_subscription_id"?: string | null
                  }
                  Update: {
                    "amount_discount_cents"?: number,"created_at"?: string,"id"?: string,"organization_id"?: string,"promo_code_id"?: string,"stripe_checkout_session_id"?: string,"stripe_subscription_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "promo_code_redemptions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promo_code_redemptions_promo_code_id_fkey"
      columns: ["promo_code_id"]
isOneToOne: false
      referencedRelation: "promo_codes"
      referencedColumns: ["id"]
    }
                  ]
                },"promo_codes": {
                  Row: {
                    "active": boolean,"amount_off_cents": number | null,"audience": string,"campaign": string,"code": string,"commission_pct": number | null,"created_at": string,"created_by": string | null,"currency": string,"deactivated_at": string | null,"duration": string,"duration_months": number | null,"expires_at": string | null,"first_time_only": boolean,"id": string,"livemode": boolean,"max_redemptions": number | null,"partner_user_id": string | null,"percent_off": number | null,"stripe_coupon_id": string,"stripe_promotion_code_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"amount_off_cents"?: number | null,"audience": string,"campaign": string,"code": string,"commission_pct"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deactivated_at"?: string | null,"duration": string,"duration_months"?: number | null,"expires_at"?: string | null,"first_time_only"?: boolean,"id"?: string,"livemode": boolean,"max_redemptions"?: number | null,"partner_user_id"?: string | null,"percent_off"?: number | null,"stripe_coupon_id": string,"stripe_promotion_code_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"amount_off_cents"?: number | null,"audience"?: string,"campaign"?: string,"code"?: string,"commission_pct"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"deactivated_at"?: string | null,"duration"?: string,"duration_months"?: number | null,"expires_at"?: string | null,"first_time_only"?: boolean,"id"?: string,"livemode"?: boolean,"max_redemptions"?: number | null,"partner_user_id"?: string | null,"percent_off"?: number | null,"stripe_coupon_id"?: string,"stripe_promotion_code_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"id": string,"next_attempt_at": string,"notification_id": string,"sent_at": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"next_attempt_at"?: string,"notification_id": string,"sent_at"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"next_attempt_at"?: string,"notification_id"?: string,"sent_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_outbox_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth_secret": string,"created_at": string,"device_label": string | null,"endpoint": string,"failure_count": number,"id": string,"last_success_at": string | null,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_secret": string,"created_at"?: string,"device_label"?: string | null,"endpoint": string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh": string,"user_id": string
                  }
                  Update: {
                    "auth_secret"?: string,"created_at"?: string,"device_label"?: string | null,"endpoint"?: string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "amount": number,"food_id": string,"id": string,"note": string | null,"organization_id": string,"recipe_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"food_id": string,"id"?: string,"note"?: string | null,"organization_id": string,"recipe_id": string,"sort_order"?: number
                  }
                  Update: {
                    "amount"?: number,"food_id"?: string,"id"?: string,"note"?: string | null,"organization_id"?: string,"recipe_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_food_id_fkey"
      columns: ["food_id"]
isOneToOne: false
      referencedRelation: "foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"instructions": string | null,"name": string,"organization_id": string,"pending_ingredients": (string)[],"prep_minutes": number | null,"servings": number,"source_note": string | null,"source_url": string | null,"tags": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"instructions"?: string | null,"name": string,"organization_id": string,"pending_ingredients"?: (string)[],"prep_minutes"?: number | null,"servings"?: number,"source_note"?: string | null,"source_url"?: string | null,"tags"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"instructions"?: string | null,"name"?: string,"organization_id"?: string,"pending_ingredients"?: (string)[],"prep_minutes"?: number | null,"servings"?: number,"source_note"?: string | null,"source_url"?: string | null,"tags"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"recovery_ingest_tokens": {
                  Row: {
                    "app_token_hash": string | null,"client_id": string,"created_at": string,"last_used_at": string | null,"organization_id": string,"token_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "app_token_hash"?: string | null,"client_id": string,"created_at"?: string,"last_used_at"?: string | null,"organization_id": string,"token_hash"?: string | null
                  }
                  Update: {
                    "app_token_hash"?: string | null,"client_id"?: string,"created_at"?: string,"last_used_at"?: string | null,"organization_id"?: string,"token_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recovery_ingest_tokens_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recovery_ingest_tokens_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"recovery_logs": {
                  Row: {
                    "client_id": string,"created_at": string,"hrv_ms": number | null,"log_date": string,"organization_id": string,"resting_hr": number | null,"sleep_minutes": number | null,"source": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"hrv_ms"?: number | null,"log_date": string,"organization_id": string,"resting_hr"?: number | null,"sleep_minutes"?: number | null,"source"?: string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"hrv_ms"?: number | null,"log_date"?: string,"organization_id"?: string,"resting_hr"?: number | null,"sleep_minutes"?: number | null,"source"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recovery_logs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recovery_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"recovery_settings": {
                  Row: {
                    "adapt_training": boolean,"client_id": string,"consent_at": string,"created_at": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adapt_training"?: boolean,"client_id": string,"consent_at"?: string,"created_at"?: string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "adapt_training"?: boolean,"client_id"?: string,"consent_at"?: string,"created_at"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recovery_settings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recovery_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_codes": {
                  Row: {
                    "client_id": string | null,"code": string,"created_at": string,"id": string,"is_active": boolean,"label": string | null,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id"?: string | null,"code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label"?: string | null,"organization_id": string
                  }
                  Update: {
                    "client_id"?: string | null,"code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label"?: string | null,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "referral_codes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referral_codes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"report_templates": {
                  Row: {
                    "archived_at": string | null,"auto_generate": boolean,"created_at": string,"created_by": string | null,"id": string,"intro": string | null,"name": string,"organization_id": string,"period_days": number,"sections": (string)[],"updated_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"auto_generate"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"intro"?: string | null,"name": string,"organization_id": string,"period_days"?: number,"sections"?: (string)[],"updated_at"?: string,"weekday"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"auto_generate"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"intro"?: string | null,"name"?: string,"organization_id"?: string,"period_days"?: number,"sections"?: (string)[],"updated_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"review_milestone_log": {
                  Row: {
                    "client_id": string,"created_at": string,"milestone": string,"organization_id": string,"result": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"milestone": string,"organization_id": string,"result": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"milestone"?: string,"organization_id"?: string,"result"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_milestone_log_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_milestone_log_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"roadmap_items": {
                  Row: {
                    "client_id": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"end_date": string | null,"id": string,"kind": string,"library_item_id": string | null,"nutrition_plan_id": string | null,"organization_id": string,"program_id": string | null,"start_date": string,"status": string,"title": string,"updated_at": string,"visible_to_client": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"id"?: string,"kind": string,"library_item_id"?: string | null,"nutrition_plan_id"?: string | null,"organization_id": string,"program_id"?: string | null,"start_date": string,"status"?: string,"title": string,"updated_at"?: string,"visible_to_client"?: boolean
                  }
                  Update: {
                    "client_id"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"id"?: string,"kind"?: string,"library_item_id"?: string | null,"nutrition_plan_id"?: string | null,"organization_id"?: string,"program_id"?: string | null,"start_date"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"visible_to_client"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "roadmap_items_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roadmap_items_library_item_id_fkey"
      columns: ["library_item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roadmap_items_nutrition_plan_id_fkey"
      columns: ["nutrition_plan_id"]
isOneToOne: false
      referencedRelation: "nutrition_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roadmap_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roadmap_items_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "workout_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"roadmap_templates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"items": NonNullable<Json>,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"items"?: NonNullable<Json>,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"items"?: NonNullable<Json>,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roadmap_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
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
                },"running_plans": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string | null,"days": (number)[],"goal_time_s": number | null,"id": string,"level": string,"long_day": number,"organization_id": string,"race": string,"race_date": string,"race_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string | null,"days": (number)[],"goal_time_s"?: number | null,"id": string,"level": string,"long_day": number,"organization_id": string,"race": string,"race_date": string,"race_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string | null,"days"?: (number)[],"goal_time_s"?: number | null,"id"?: string,"level"?: string,"long_day"?: number,"organization_id"?: string,"race"?: string,"race_date"?: string,"race_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "running_plans_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "running_plans_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_meals": {
                  Row: {
                    "client_id": string,"created_at": string,"id": string,"items": NonNullable<Json>,"name": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"id"?: string,"items"?: NonNullable<Json>,"name": string,"organization_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"id"?: string,"items"?: NonNullable<Json>,"name"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_meals_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_meals_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"screen_recordings": {
                  Row: {
                    "client_id": string,"context_id": string | null,"context_type": string | null,"created_at": string,"created_by": string | null,"duration_s": number | null,"file_id": string,"id": string,"message": string | null,"organization_id": string,"seen_at": string | null,"sent_at": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"context_id"?: string | null,"context_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_s"?: number | null,"file_id": string,"id": string,"message"?: string | null,"organization_id": string,"seen_at"?: string | null,"sent_at"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"context_id"?: string | null,"context_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_s"?: number | null,"file_id"?: string,"id"?: string,"message"?: string | null,"organization_id"?: string,"seen_at"?: string | null,"sent_at"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "screen_recordings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "screen_recordings_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "screen_recordings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"self_experiments": {
                  Row: {
                    "change_text": string | null,"client_id": string,"created_at": string,"days": number,"id": string,"metric": string,"organization_id": string,"start_date": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "change_text"?: string | null,"client_id": string,"created_at"?: string,"days": number,"id": string,"metric": string,"organization_id": string,"start_date": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "change_text"?: string | null,"client_id"?: string,"created_at"?: string,"days"?: number,"id"?: string,"metric"?: string,"organization_id"?: string,"start_date"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "self_experiments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "self_experiments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"signup_attribution": {
                  Row: {
                    "created_at": string,"source": string | null,"user_id": string,"utm_campaign": string | null,"utm_medium": string | null,"utm_source": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"source"?: string | null,"user_id": string,"utm_campaign"?: string | null,"utm_medium"?: string | null,"utm_source"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"source"?: string | null,"user_id"?: string,"utm_campaign"?: string | null,"utm_medium"?: string | null,"utm_source"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"soreness_logs": {
                  Row: {
                    "client_id": string,"levels": NonNullable<Json>,"log_date": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"levels"?: NonNullable<Json>,"log_date": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"levels"?: NonNullable<Json>,"log_date"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "soreness_logs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "soreness_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"streak_jokers": {
                  Row: {
                    "client_id": string,"created_at": string,"habit_id": string,"id": string,"joker_date": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"habit_id": string,"id": string,"joker_date": string,"organization_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"habit_id"?: string,"id"?: string,"joker_date"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "streak_jokers_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "streak_jokers_habit_id_fkey"
      columns: ["habit_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "streak_jokers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"strength_targets": {
                  Row: {
                    "client_id": string,"created_at": string,"exercise_id": string,"organization_id": string,"target_kg": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"exercise_id": string,"organization_id": string,"target_kg": number,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"exercise_id"?: string,"organization_id"?: string,"target_kg"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "strength_targets_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "strength_targets_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "strength_targets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"stripe_customers": {
                  Row: {
                    "created_at": string,"organization_id": string,"stripe_customer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"organization_id": string,"stripe_customer_id": string
                  }
                  Update: {
                    "created_at"?: string,"organization_id"?: string,"stripe_customer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stripe_customers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"stripe_events": {
                  Row: {
                    "error": string | null,"id": string,"livemode": boolean,"processed_at": string | null,"received_at": string,"status": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"id": string,"livemode"?: boolean,"processed_at"?: string | null,"received_at"?: string,"status"?: string,"type": string
                  }
                  Update: {
                    "error"?: string | null,"id"?: string,"livemode"?: boolean,"processed_at"?: string | null,"received_at"?: string,"status"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"studio_classes": {
                  Row: {
                    "cancel_hours": number,"cancelled_at": string | null,"capacity": number,"created_at": string,"created_by": string | null,"description": string | null,"ends_at": string,"id": string,"location_id": string,"organization_id": string,"room_id": string | null,"series_id": string | null,"starts_at": string,"title": string,"trainer_user_id": string | null,"updated_at": string,"waitlist": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_hours"?: number,"cancelled_at"?: string | null,"capacity": number,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at": string,"id"?: string,"location_id": string,"organization_id": string,"room_id"?: string | null,"series_id"?: string | null,"starts_at": string,"title": string,"trainer_user_id"?: string | null,"updated_at"?: string,"waitlist"?: boolean
                  }
                  Update: {
                    "cancel_hours"?: number,"cancelled_at"?: string | null,"capacity"?: number,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string,"id"?: string,"location_id"?: string,"organization_id"?: string,"room_id"?: string | null,"series_id"?: string | null,"starts_at"?: string,"title"?: string,"trainer_user_id"?: string | null,"updated_at"?: string,"waitlist"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_classes_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_classes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_classes_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "location_rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_visits": {
                  Row: {
                    "appointment_id": string | null,"checked_in_at": string,"checked_in_by": string | null,"class_id": string | null,"client_id": string,"id": string,"location_id": string | null,"method": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"checked_in_at"?: string,"checked_in_by"?: string | null,"class_id"?: string | null,"client_id": string,"id"?: string,"location_id"?: string | null,"method": string,"organization_id": string
                  }
                  Update: {
                    "appointment_id"?: string | null,"checked_in_at"?: string,"checked_in_by"?: string | null,"class_id"?: string | null,"client_id"?: string,"id"?: string,"location_id"?: string | null,"method"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_visits_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_visits_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "studio_classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_visits_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_visits_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_visits_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"subscription_cancellations": {
                  Row: {
                    "audience": string,"comment": string | null,"created_at": string,"id": string,"organization_id": string,"outcome": string,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience": string,"comment"?: string | null,"created_at"?: string,"id"?: string,"organization_id": string,"outcome": string,"reason"?: string | null
                  }
                  Update: {
                    "audience"?: string,"comment"?: string | null,"created_at"?: string,"id"?: string,"organization_id"?: string,"outcome"?: string,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscription_cancellations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"subscription_plans": {
                  Row: {
                    "ai_requests_month": number | null,"api_requests_day": number | null,"archived_at": string | null,"audience": string,"contact_sales": boolean,"created_at": string,"description": string | null,"features": (string)[],"id": string,"is_public": boolean,"key": string,"max_active_clients": number | null,"max_staff": number | null,"name": string,"sort": number,"storage_mb": number | null,"updated_at": string,"video_storage_mb": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_requests_month"?: number | null,"api_requests_day"?: number | null,"archived_at"?: string | null,"audience"?: string,"contact_sales"?: boolean,"created_at"?: string,"description"?: string | null,"features"?: (string)[],"id"?: string,"is_public"?: boolean,"key": string,"max_active_clients"?: number | null,"max_staff"?: number | null,"name": string,"sort"?: number,"storage_mb"?: number | null,"updated_at"?: string,"video_storage_mb"?: number | null
                  }
                  Update: {
                    "ai_requests_month"?: number | null,"api_requests_day"?: number | null,"archived_at"?: string | null,"audience"?: string,"contact_sales"?: boolean,"created_at"?: string,"description"?: string | null,"features"?: (string)[],"id"?: string,"is_public"?: boolean,"key"?: string,"max_active_clients"?: number | null,"max_staff"?: number | null,"name"?: string,"sort"?: number,"storage_mb"?: number | null,"updated_at"?: string,"video_storage_mb"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"subscriptions": {
                  Row: {
                    "cancel_at_period_end": boolean,"canceled_at": string | null,"created_at": string,"current_period_end": string | null,"id": string,"interval": Database["public"]['Enums']["plan_interval"] | null,"manual_grant": boolean,"manual_note": string | null,"manual_until": string | null,"organization_id": string,"pause_until": string | null,"plan_id": string,"retention_offer_used_at": string | null,"status": Database["public"]['Enums']["subscription_status"],"stripe_event_created": string | null,"stripe_price_id": string | null,"stripe_subscription_id": string | null,"trial_end": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_at_period_end"?: boolean,"canceled_at"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"id"?: string,"interval"?: Database["public"]['Enums']["plan_interval"] | null,"manual_grant"?: boolean,"manual_note"?: string | null,"manual_until"?: string | null,"organization_id": string,"pause_until"?: string | null,"plan_id": string,"retention_offer_used_at"?: string | null,"status": Database["public"]['Enums']["subscription_status"],"stripe_event_created"?: string | null,"stripe_price_id"?: string | null,"stripe_subscription_id"?: string | null,"trial_end"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "cancel_at_period_end"?: boolean,"canceled_at"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"id"?: string,"interval"?: Database["public"]['Enums']["plan_interval"] | null,"manual_grant"?: boolean,"manual_note"?: string | null,"manual_until"?: string | null,"organization_id"?: string,"pause_until"?: string | null,"plan_id"?: string,"retention_offer_used_at"?: string | null,"status"?: Database["public"]['Enums']["subscription_status"],"stripe_event_created"?: string | null,"stripe_price_id"?: string | null,"stripe_subscription_id"?: string | null,"trial_end"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "subscription_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"supplement_intakes": {
                  Row: {
                    "client_id": string,"intake_date": string,"item_id": string,"organization_id": string,"taken_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"intake_date": string,"item_id": string,"organization_id": string,"taken_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"intake_date"?: string,"item_id"?: string,"organization_id"?: string,"taken_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplement_intakes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplement_intakes_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "supplement_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplement_intakes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"supplement_items": {
                  Row: {
                    "active": boolean,"by_staff": boolean,"client_id": string,"created_at": string,"created_by": string | null,"dose": string | null,"id": string,"name": string,"notes": string | null,"organization_id": string,"sort_order": number,"timing": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"by_staff"?: boolean,"client_id": string,"created_at"?: string,"created_by"?: string | null,"dose"?: string | null,"id": string,"name": string,"notes"?: string | null,"organization_id": string,"sort_order"?: number,"timing"?: string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "active"?: boolean,"by_staff"?: boolean,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"dose"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"organization_id"?: string,"sort_order"?: number,"timing"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplement_items_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplement_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"support_attachments": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"message_id": string | null,"mime_type": string,"path": string,"size_bytes": number,"status": string,"ticket_id": string | null,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id": string,"message_id"?: string | null,"mime_type": string,"path": string,"size_bytes": number,"status"?: string,"ticket_id"?: string | null,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"message_id"?: string | null,"mime_type"?: string,"path"?: string,"size_bytes"?: number,"status"?: string,"ticket_id"?: string | null,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_attachments_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "support_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_attachments_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_messages": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"is_staff": boolean,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"is_staff"?: boolean,"ticket_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"is_staff"?: boolean,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "category": string,"created_at": string,"created_by": string,"id": string,"last_reply_at": string,"last_reply_by_staff": boolean,"organization_id": string | null,"priority": string,"status": string,"subject": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"created_by": string,"id"?: string,"last_reply_at"?: string,"last_reply_by_staff"?: boolean,"organization_id"?: string | null,"priority"?: string,"status"?: string,"subject": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"last_reply_at"?: string,"last_reply_by_staff"?: boolean,"organization_id"?: string | null,"priority"?: string,"status"?: string,"subject"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_tickets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"survey_requests": {
                  Row: {
                    "answers": Json | null,"client_id": string,"declined_at": string | null,"id": string,"intro": string | null,"organization_id": string,"questions": NonNullable<Json>,"responded_at": string | null,"sent_at": string,"sent_by": string | null,"survey_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: Json | null,"client_id": string,"declined_at"?: string | null,"id"?: string,"intro"?: string | null,"organization_id": string,"questions": NonNullable<Json>,"responded_at"?: string | null,"sent_at"?: string,"sent_by"?: string | null,"survey_id": string,"title": string
                  }
                  Update: {
                    "answers"?: Json | null,"client_id"?: string,"declined_at"?: string | null,"id"?: string,"intro"?: string | null,"organization_id"?: string,"questions"?: NonNullable<Json>,"responded_at"?: string | null,"sent_at"?: string,"sent_by"?: string | null,"survey_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "survey_requests_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "survey_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "survey_requests_survey_id_fkey"
      columns: ["survey_id"]
isOneToOne: false
      referencedRelation: "surveys"
      referencedColumns: ["id"]
    }
                  ]
                },"surveys": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"intro": string | null,"kind": string,"organization_id": string,"questions": NonNullable<Json>,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"intro"?: string | null,"kind"?: string,"organization_id": string,"questions": NonNullable<Json>,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"intro"?: string | null,"kind"?: string,"organization_id"?: string,"questions"?: NonNullable<Json>,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "surveys_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"system_banners": {
                  Row: {
                    "audiences": (string)[],"created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"message": string,"plans": (string)[],"starts_at": string,"tone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audiences": (string)[],"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"message": string,"plans"?: (string)[],"starts_at"?: string,"tone"?: string
                  }
                  Update: {
                    "audiences"?: (string)[],"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"message"?: string,"plans"?: (string)[],"starts_at"?: string,"tone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"system_incidents": {
                  Row: {
                    "check_key": string,"detail": NonNullable<Json>,"id": string,"is_public": boolean,"last_seen_at": string,"resolved_at": string | null,"severity": string,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "check_key": string,"detail"?: NonNullable<Json>,"id"?: string,"is_public"?: boolean,"last_seen_at"?: string,"resolved_at"?: string | null,"severity": string,"started_at"?: string
                  }
                  Update: {
                    "check_key"?: string,"detail"?: NonNullable<Json>,"id"?: string,"is_public"?: boolean,"last_seen_at"?: string,"resolved_at"?: string | null,"severity"?: string,"started_at"?: string
                  }
                  Relationships: [
                    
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
                },"time_capsules": {
                  Row: {
                    "client_id": string,"created_at": string,"id": string,"message": string,"open_on": string,"opened_at": string | null,"organization_id": string,"snapshot": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"id": string,"message": string,"open_on": string,"opened_at"?: string | null,"organization_id": string,"snapshot"?: NonNullable<Json>
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"id"?: string,"message"?: string,"open_on"?: string,"opened_at"?: string | null,"organization_id"?: string,"snapshot"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_capsules_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_capsules_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"training_adjustments": {
                  Row: {
                    "after": NonNullable<Json>,"before": NonNullable<Json>,"client_id": string,"created_at": string,"decided_by": string | null,"decision": string,"draft_version_id": string | null,"exercise_id": string | null,"exercise_name": string,"id": string,"kind": string,"method": string | null,"note": string | null,"organization_id": string,"program_id": string | null,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "after"?: NonNullable<Json>,"before"?: NonNullable<Json>,"client_id": string,"created_at"?: string,"decided_by"?: string | null,"decision": string,"draft_version_id"?: string | null,"exercise_id"?: string | null,"exercise_name": string,"id"?: string,"kind": string,"method"?: string | null,"note"?: string | null,"organization_id": string,"program_id"?: string | null,"reason"?: string | null
                  }
                  Update: {
                    "after"?: NonNullable<Json>,"before"?: NonNullable<Json>,"client_id"?: string,"created_at"?: string,"decided_by"?: string | null,"decision"?: string,"draft_version_id"?: string | null,"exercise_id"?: string | null,"exercise_name"?: string,"id"?: string,"kind"?: string,"method"?: string | null,"note"?: string | null,"organization_id"?: string,"program_id"?: string | null,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_adjustments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_adjustments_draft_version_id_fkey"
      columns: ["draft_version_id"]
isOneToOne: false
      referencedRelation: "workout_program_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_adjustments_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_adjustments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_adjustments_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "workout_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"training_deloads": {
                  Row: {
                    "client_id": string,"created_at": string,"end_date": string,"id": string,"organization_id": string,"reasons": (string)[],"start_date": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"end_date": string,"id": string,"organization_id": string,"reasons"?: (string)[],"start_date": string,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"end_date"?: string,"id"?: string,"organization_id"?: string,"reasons"?: (string)[],"start_date"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_deloads_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_deloads_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"training_partners": {
                  Row: {
                    "created_at": string,"user_a": string,"user_b": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_a": string,"user_b": string
                  }
                  Update: {
                    "created_at"?: string,"user_a"?: string,"user_b"?: string
                  }
                  Relationships: [
                    
                  ]
                },"training_schedules": {
                  Row: {
                    "client_id": string,"in_feed": boolean,"minutes": number,"organization_id": string,"start_time": string,"updated_at": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"in_feed"?: boolean,"minutes": number,"organization_id": string,"start_time": string,"updated_at"?: string,"weekdays": (number)[]
                  }
                  Update: {
                    "client_id"?: string,"in_feed"?: boolean,"minutes"?: number,"organization_id"?: string,"start_time"?: string,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_schedules_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_schedules_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"trial_reminders": {
                  Row: {
                    "organization_id": string,"sent_at": string,"stage": number
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"sent_at"?: string,"stage": number
                  }
                  Update: {
                    "organization_id"?: string,"sent_at"?: string,"stage"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "trial_reminders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"user_devices": {
                  Row: {
                    "alert_state": string,"browser": string,"first_seen": string,"kind": string,"last_seen": string,"os": string,"session_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_state"?: string,"browser"?: string,"first_seen"?: string,"kind"?: string,"last_seen"?: string,"os"?: string,"session_id": string,"user_id": string
                  }
                  Update: {
                    "alert_state"?: string,"browser"?: string,"first_seen"?: string,"kind"?: string,"last_seen"?: string,"os"?: string,"session_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"video_analyses": {
                  Row: {
                    "client_id": string,"client_note": string | null,"compare_file_id": string | null,"created_at": string,"created_by": string | null,"id": string,"organization_id": string,"seen_at": string | null,"shared_at": string | null,"status": string,"summary": string | null,"title": string,"updated_at": string,"video_file_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"client_note"?: string | null,"compare_file_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id": string,"organization_id": string,"seen_at"?: string | null,"shared_at"?: string | null,"status"?: string,"summary"?: string | null,"title": string,"updated_at"?: string,"video_file_id": string
                  }
                  Update: {
                    "client_id"?: string,"client_note"?: string | null,"compare_file_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id"?: string,"seen_at"?: string | null,"shared_at"?: string | null,"status"?: string,"summary"?: string | null,"title"?: string,"updated_at"?: string,"video_file_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_analyses_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_analyses_compare_file_id_fkey"
      columns: ["compare_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_analyses_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_analyses_video_file_id_fkey"
      columns: ["video_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    }
                  ]
                },"video_annotations": {
                  Row: {
                    "analysis_id": string,"audio_file_id": string | null,"body": string | null,"client_id": string,"color": string,"created_at": string,"created_by": string | null,"id": string,"kind": string,"organization_id": string,"points": NonNullable<Json>,"t_end": number | null,"t_start": number,"track": string
                  }
                  ComputedFields: never
                  Insert: {
                    "analysis_id": string,"audio_file_id"?: string | null,"body"?: string | null,"client_id": string,"color"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"organization_id": string,"points"?: NonNullable<Json>,"t_end"?: number | null,"t_start": number,"track"?: string
                  }
                  Update: {
                    "analysis_id"?: string,"audio_file_id"?: string | null,"body"?: string | null,"client_id"?: string,"color"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"organization_id"?: string,"points"?: NonNullable<Json>,"t_end"?: number | null,"t_start"?: number,"track"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_annotations_analysis_id_fkey"
      columns: ["analysis_id"]
isOneToOne: false
      referencedRelation: "video_analyses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_annotations_audio_file_id_fkey"
      columns: ["audio_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_annotations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_annotations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"water_logs": {
                  Row: {
                    "client_id": string,"log_date": string,"ml": number,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"log_date": string,"ml"?: number,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"log_date"?: string,"ml"?: number,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "water_logs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "water_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_deliveries": {
                  Row: {
                    "attempts": number,"claimed_at": string | null,"created_at": string,"delivered_at": string | null,"endpoint_id": string,"event_type": string,"id": string,"last_error": string | null,"next_attempt_at": string,"organization_id": string,"payload": NonNullable<Json>,"response_status": number | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"claimed_at"?: string | null,"created_at"?: string,"delivered_at"?: string | null,"endpoint_id": string,"event_type": string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"organization_id": string,"payload": NonNullable<Json>,"response_status"?: number | null,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"claimed_at"?: string | null,"created_at"?: string,"delivered_at"?: string | null,"endpoint_id"?: string,"event_type"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"organization_id"?: string,"payload"?: NonNullable<Json>,"response_status"?: number | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhook_deliveries_endpoint_id_fkey"
      columns: ["endpoint_id"]
isOneToOne: false
      referencedRelation: "webhook_endpoints"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "webhook_deliveries_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_endpoints": {
                  Row: {
                    "consecutive_failures": number,"created_at": string,"created_by": string | null,"description": string | null,"disabled_reason": string | null,"enabled": boolean,"events": (string)[],"id": string,"mode": string,"organization_id": string,"secret": string,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consecutive_failures"?: number,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"disabled_reason"?: string | null,"enabled"?: boolean,"events": (string)[],"id"?: string,"mode"?: string,"organization_id": string,"secret": string,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "consecutive_failures"?: number,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"disabled_reason"?: string | null,"enabled"?: boolean,"events"?: (string)[],"id"?: string,"mode"?: string,"organization_id"?: string,"secret"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhook_endpoints_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"widget_tokens": {
                  Row: {
                    "client_id": string,"created_at": string,"organization_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"organization_id": string,"token_hash": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"organization_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "widget_tokens_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "widget_tokens_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"winback_mails": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"promo_code_id": string | null,"sent_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"promo_code_id"?: string | null,"sent_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"promo_code_id"?: string | null,"sent_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "winback_mails_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "winback_mails_promo_code_id_fkey"
      columns: ["promo_code_id"]
isOneToOne: false
      referencedRelation: "promo_codes"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_days": {
                  Row: {
                    "circuits": NonNullable<Json>,"day_index": number,"id": string,"is_rest": boolean,"name": string | null,"notes": string | null,"organization_id": string,"week_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "circuits"?: NonNullable<Json>,"day_index": number,"id"?: string,"is_rest"?: boolean,"name"?: string | null,"notes"?: string | null,"organization_id": string,"week_id": string
                  }
                  Update: {
                    "circuits"?: NonNullable<Json>,"day_index"?: number,"id"?: string,"is_rest"?: boolean,"name"?: string | null,"notes"?: string | null,"organization_id"?: string,"week_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_days_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_days_week_id_fkey"
      columns: ["week_id"]
isOneToOne: false
      referencedRelation: "workout_weeks"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_exercises": {
                  Row: {
                    "day_id": string,"distance_m": number | null,"duration_seconds": number | null,"exercise_id": string,"group_key": string | null,"id": string,"notes": string | null,"organization_id": string,"reps_max": number | null,"reps_min": number | null,"rest_seconds": number | null,"rir": number | null,"rpe": number | null,"set_type": Database["public"]['Enums']["set_type"],"sets": number,"sort_order": number,"tempo": string | null,"warmup_sets": number,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "day_id": string,"distance_m"?: number | null,"duration_seconds"?: number | null,"exercise_id": string,"group_key"?: string | null,"id"?: string,"notes"?: string | null,"organization_id": string,"reps_max"?: number | null,"reps_min"?: number | null,"rest_seconds"?: number | null,"rir"?: number | null,"rpe"?: number | null,"set_type"?: Database["public"]['Enums']["set_type"],"sets"?: number,"sort_order": number,"tempo"?: string | null,"warmup_sets"?: number,"weight_kg"?: number | null
                  }
                  Update: {
                    "day_id"?: string,"distance_m"?: number | null,"duration_seconds"?: number | null,"exercise_id"?: string,"group_key"?: string | null,"id"?: string,"notes"?: string | null,"organization_id"?: string,"reps_max"?: number | null,"reps_min"?: number | null,"rest_seconds"?: number | null,"rir"?: number | null,"rpe"?: number | null,"set_type"?: Database["public"]['Enums']["set_type"],"sets"?: number,"sort_order"?: number,"tempo"?: string | null,"warmup_sets"?: number,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_exercises_day_id_fkey"
      columns: ["day_id"]
isOneToOne: false
      referencedRelation: "workout_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_exercises_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_exercises_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_program_versions": {
                  Row: {
                    "change_note": string | null,"created_at": string,"created_by": string | null,"effective_from": string | null,"id": string,"organization_id": string,"program_id": string,"published_at": string | null,"status": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "change_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_from"?: string | null,"id"?: string,"organization_id": string,"program_id": string,"published_at"?: string | null,"status"?: string,"version": number
                  }
                  Update: {
                    "change_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"effective_from"?: string | null,"id"?: string,"organization_id"?: string,"program_id"?: string,"published_at"?: string | null,"status"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_program_versions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_program_versions_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "workout_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_programs": {
                  Row: {
                    "archived_at": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"derived_from": string | null,"description": string | null,"goal": string | null,"id": string,"is_template": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"derived_from"?: string | null,"description"?: string | null,"goal"?: string | null,"id"?: string,"is_template"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"derived_from"?: string | null,"description"?: string | null,"goal"?: string | null,"id"?: string,"is_template"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_programs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_programs_derived_from_fkey"
      columns: ["derived_from"]
isOneToOne: false
      referencedRelation: "workout_programs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_programs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_sessions": {
                  Row: {
                    "assignment_id": string | null,"circuit_results": NonNullable<Json>,"client_id": string,"created_at": string,"finished_at": string | null,"id": string,"live_session_id": string | null,"logged_by": string | null,"notes": string | null,"organization_id": string,"paused_seconds": number,"perceived_exertion": number | null,"started_at": string,"status": string,"title": string,"updated_at": string,"workout_day_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id"?: string | null,"circuit_results"?: NonNullable<Json>,"client_id": string,"created_at"?: string,"finished_at"?: string | null,"id": string,"live_session_id"?: string | null,"logged_by"?: string | null,"notes"?: string | null,"organization_id": string,"paused_seconds"?: number,"perceived_exertion"?: number | null,"started_at"?: string,"status"?: string,"title": string,"updated_at"?: string,"workout_day_id"?: string | null
                  }
                  Update: {
                    "assignment_id"?: string | null,"circuit_results"?: NonNullable<Json>,"client_id"?: string,"created_at"?: string,"finished_at"?: string | null,"id"?: string,"live_session_id"?: string | null,"logged_by"?: string | null,"notes"?: string | null,"organization_id"?: string,"paused_seconds"?: number,"perceived_exertion"?: number | null,"started_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"workout_day_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sessions_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "program_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_live_session_id_fkey"
      columns: ["live_session_id"]
isOneToOne: false
      referencedRelation: "live_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_workout_day_id_fkey"
      columns: ["workout_day_id"]
isOneToOne: false
      referencedRelation: "workout_days"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_sets": {
                  Row: {
                    "client_id": string,"completed": boolean,"completed_at": string | null,"distance_m": number | null,"duration_seconds": number | null,"exercise_id": string | null,"exercise_name": string,"exercise_order": number,"id": string,"notes": string | null,"organization_id": string,"planned_exercise_id": string | null,"reps": number | null,"rir": number | null,"rpe": number | null,"session_id": string,"set_index": number,"set_type": Database["public"]['Enums']["set_type"],"updated_at": string,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"completed"?: boolean,"completed_at"?: string | null,"distance_m"?: number | null,"duration_seconds"?: number | null,"exercise_id"?: string | null,"exercise_name": string,"exercise_order"?: number,"id": string,"notes"?: string | null,"organization_id": string,"planned_exercise_id"?: string | null,"reps"?: number | null,"rir"?: number | null,"rpe"?: number | null,"session_id": string,"set_index": number,"set_type"?: Database["public"]['Enums']["set_type"],"updated_at"?: string,"weight_kg"?: number | null
                  }
                  Update: {
                    "client_id"?: string,"completed"?: boolean,"completed_at"?: string | null,"distance_m"?: number | null,"duration_seconds"?: number | null,"exercise_id"?: string | null,"exercise_name"?: string,"exercise_order"?: number,"id"?: string,"notes"?: string | null,"organization_id"?: string,"planned_exercise_id"?: string | null,"reps"?: number | null,"rir"?: number | null,"rpe"?: number | null,"session_id"?: string,"set_index"?: number,"set_type"?: Database["public"]['Enums']["set_type"],"updated_at"?: string,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sets_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_planned_exercise_id_fkey"
      columns: ["planned_exercise_id"]
isOneToOne: false
      referencedRelation: "workout_exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_weeks": {
                  Row: {
                    "id": string,"is_deload": boolean,"label": string | null,"organization_id": string,"phase": string | null,"version_id": string,"week_index": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"is_deload"?: boolean,"label"?: string | null,"organization_id": string,"phase"?: string | null,"version_id": string,"week_index": number
                  }
                  Update: {
                    "id"?: string,"is_deload"?: boolean,"label"?: string | null,"organization_id"?: string,"phase"?: string | null,"version_id"?: string,"week_index"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_weeks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_weeks_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "workout_program_versions"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "ab_track":
{ Args: { "p_event": string,"p_key": string,"p_variant": string }; Returns: undefined
                           },
"accept_contract":
{ Args: { "p_contract": string,"p_sha256": string }; Returns: undefined
                           },
"accept_invitation":
{ Args: { "p_confirm_adult"?: boolean,"p_token": string }; Returns: string
                           },
"achievement_progress":
{ Args: { "p_client": string }; Returns: {
              "metric": string,"value": number
            }[]
                           },
"activate_my_substitutions":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"active_ab_experiment":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"add_conversation_members":
{ Args: { "p_client_ids": (string)[],"p_conv": string,"p_staff_ids": (string)[] }; Returns: undefined
                           },
"admin_action_list":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_coach_health":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_create_promo_code":
{ Args: { "p": Json }; Returns: string
                           },
"admin_end_grant":
{ Args: { "p_org": string,"p_reason": string }; Returns: undefined
                           },
"admin_extend_trial":
{ Args: { "p_days": number,"p_org": string,"p_reason": string }; Returns: undefined
                           },
"admin_feature_paths":
{ Args: { "p_days"?: number,"p_kind"?: string }; Returns: Json
                           },
"admin_feature_usage":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"admin_funnel":
{ Args: { "p_days"?: number,"p_kind"?: string }; Returns: Json
                           },
"admin_grant_plan":
{ Args: { "p_org": string,"p_plan": string,"p_reason": string,"p_until": string }; Returns: undefined
                           },
"admin_list_listings":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_list_organizations":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string }; Returns: Json
                           },
"admin_list_reviews":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_list_users":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string }; Returns: Json
                           },
"admin_moderate_review":
{ Args: { "p_action": string,"p_note": string,"p_review": string }; Returns: undefined
                           },
"admin_newsletter_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_open_contact_requests":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"admin_org_costs":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"admin_org_view":
{ Args: { "p_org": string }; Returns: Json
                           },
"admin_partner_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_platform_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_promo_code_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_queue_reminder":
{ Args: { "p_bodies": Json,"p_kind": string,"p_org": string,"p_subject_key": string }; Returns: undefined
                           },
"admin_queue_winback":
{ Args: { "p_bodies": Json,"p_org": string,"p_promo"?: string }; Returns: undefined
                           },
"admin_record_partner_payout":
{ Args: { "p_month": string,"p_partner": string }; Returns: number
                           },
"admin_referral_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_revenue_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_review_listing":
{ Args: { "p_approve": boolean,"p_note": string,"p_org": string }; Returns: undefined
                           },
"admin_set_code_partner":
{ Args: { "p_code": string,"p_email": string,"p_pct": number }; Returns: undefined
                           },
"admin_set_organization_status":
{ Args: { "p_org": string,"p_reason": string,"p_status": Database["public"]['Enums']["org_status"] }; Returns: undefined
                           },
"admin_set_promo_code_active":
{ Args: { "p_active": boolean,"p_id": string }; Returns: string
                           },
"admin_set_user_lock":
{ Args: { "p_locked": boolean,"p_reason": string,"p_user": string }; Returns: undefined
                           },
"admin_system_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_tax_export":
{ Args: { "p_period": string }; Returns: Json
                           },
"admin_view_as":
{ Args: { "p_plan": string,"p_role": string }; Returns: string
                           },
"admin_weekly_snapshot":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_winback_list":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"affiliate_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"agree_coach_request":
{ Args: { "p_request": string }; Returns: string
                           },
"ai_consume_quota":
{ Args: { "p_feature": string,"p_org": string }; Returns: boolean
                           },
"ai_plan_draft_consume":
{ Args: { "p_client": string }; Returns: string
                           },
"ai_plan_draft_status":
{ Args: { "p_client": string }; Returns: Json
                           },
"answer_pulse":
{ Args: { "p_comment": string,"p_id": string,"p_score": number }; Returns: undefined
                           },
"api_authenticate":
{ Args: { "p_hash": string }; Returns: {
              "allowed": boolean,"hits": number,"key_id": string,"mode": string,"organization_id": string,"rate_limit": number,"reason": string,"scopes": (string)[]
            }[]
                           },
"api_can_activate_client":
{ Args: { "p_org": string }; Returns: boolean
                           },
"app_branding":
{ Args: { "p_org": string }; Returns: Json
                           },
"app_branding_for_host":
{ Args: { "p_host": string }; Returns: Json
                           },
"audit_client_export":
{ Args: { "p_client": string }; Returns: undefined
                           },
"automation_preview":
{ Args: { "p_automation": string,"p_client": string }; Returns: Json
                           },
"available_slots":
{ Args: { "p_from": string,"p_host": string,"p_to": string,"p_type": string }; Returns: {
              "ends_at": string,"starts_at": string
            }[]
                           },
"billing_prices_published":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"book_appointment":
{ Args: { "p_host": string,"p_note"?: string,"p_start": string,"p_type": string }; Returns: string
                           },
"book_class":
{ Args: { "p_class": string }; Returns: string
                           },
"bookable_hosts":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"user_id": string
            }[]
                           },
"bookable_package":
{ Args: { "p_package": string,"p_slug": string }; Returns: Json
                           },
"broadcast_recipient_count":
{ Args: { "p_audience": string,"p_group": string,"p_org": string }; Returns: number
                           },
"calendar_feed_create":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"calendar_feed_delete":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"calendar_feed_events":
{ Args: { "p_token": string }; Returns: Json
                           },
"calendar_feed_training":
{ Args: { "p_token": string }; Returns: Json
                           },
"cancel_broadcast":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_class_booking":
{ Args: { "p_class": string }; Returns: undefined
                           },
"cancel_contract":
{ Args: { "p_contract": string,"p_reason"?: string }; Returns: string
                           },
"cancel_paused_consumer_subscription":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"cancellation_stats":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"challenge_leaderboard":
{ Args: { "p_challenge": string }; Returns: {
              "client_id": string,"hidden": boolean,"is_me": boolean,"label": string,"rank": number,"team_id": string,"value": number
            }[]
                           },
"challenge_team_board":
{ Args: { "p_challenge": string }; Returns: {
              "color": string,"is_mine": boolean,"members": number,"name": string,"rank": number,"team_id": string,"value": number
            }[]
                           },
"chat_reply_advertised":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"chat_reply_consented_clients":
{ Args: { "p_clients": (string)[] }; Returns: string[]
                           },
"chat_reply_status":
{ Args: { "p_org": string }; Returns: string
                           },
"checkout_price":
{ Args: { "p_interval": Database["public"]['Enums']["plan_interval"],"p_org": string,"p_plan": string }; Returns: {
              "amount_cents": number,"currency": string,"ends_at": string,"label": string,"stripe_price_id": string,"variant": string
            }[]
                           },
"claim_device_alerts":
{ Args: { "p_limit"?: number }; Returns: {
              "browser": string,"first_seen": string,"kind": string,"os": string,"session_id": string,"user_id": string
            }[]
                           },
"claim_email_outbox":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,"body": string,"email": string,"id": string,"locale": string,"subject_key": string,"subject_params": Json
            }[]
                           },
"claim_newsletter_issue":
{ Args: { "p_month": string,"p_releases": number }; Returns: {
              "locale": string,"token": string,"user_id": string
            }[]
                           },
"claim_privacy_deadline_notices":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_push_outbox":
{ Args: { "p_limit"?: number }; Returns: {
              "category": string,"id": string,"link": string,"locale": string,"subscriptions": Json,"user_id": string
            }[]
                           },
"claim_stale_community_media":
{ Args: { "p_limit"?: number }; Returns: {
              "path": string
            }[]
                           },
"claim_stale_exercise_videos":
{ Args: { "p_limit"?: number }; Returns: {
              "path": string
            }[]
                           },
"claim_stale_pending_files":
{ Args: { "p_limit"?: number }; Returns: {
              "bucket": string,"id": string,"path": string
            }[]
                           },
"claim_stale_support_attachments":
{ Args: { "p_limit"?: number }; Returns: {
              "path": string
            }[]
                           },
"claim_trial_reminders":
{ Args: { "p_limit"?: number }; Returns: {
              "kind": string,"locale": string,"organization_id": string,"stage": number,"steps": Json,"trial_end": string,"user_id": string
            }[]
                           },
"claim_webhook_deliveries":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,"event_type": string,"id": string,"payload": Json,"secret": string,"url": string
            }[]
                           },
"class_spots":
{ Args: { "p_classes": (string)[] }; Returns: {
              "class_id": string,"taken": number
            }[]
                           },
"client_access_mode":
{ Args: { "p_client": string }; Returns: string
                           },
"client_ai_consent":
{ Args: { "p_client": string }; Returns: boolean
                           },
"client_cancel_appointment":
{ Args: { "p_id": string,"p_reason"?: string }; Returns: undefined
                           },
"client_churn_signals":
{ Args: { "p_org": string }; Returns: {
              "checkins_due_28": number,"checkins_missed_28": number,"client_id": string,"client_locale": string,"coaching_start": string,"contract_end": string,"created_at": string,"first_name": string,"has_account": boolean,"last_activity_at": string,"last_name": string,"last_rating": number,"last_staff_message_at": string,"mood_avg_7": number,"mood_avg_prev_21": number,"mood_count_7": number,"nutrition_days_14": number,"nutrition_days_prev_28": number,"payment_issues": number,"status": string,"workouts_14": number,"workouts_prev_28": number
            }[]
                           },
"client_engagement":
{ Args: { "p_org": string }; Returns: {
              "client_id": string,"coaching_end": string,"contract_end": string,"first_name": string,"follow_up_at": string,"last_activity_at": string,"last_name": string,"last_rating": number,"open_checkins": number,"overdue_checkins": number,"status": string,"surveys_open": number
            }[]
                           },
"client_report":
{ Args: { "p_client": string,"p_from": string,"p_to": string }; Returns: Json
                           },
"client_reschedule_appointment":
{ Args: { "p_id": string,"p_start": string }; Returns: undefined
                           },
"coach_dashboard_extra":
{ Args: { "p_days": number,"p_org": string }; Returns: Json
                           },
"coach_dashboard_stats":
{ Args: { "p_org": string }; Returns: Json
                           },
"coach_finder_list":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"coach_finder_profile":
{ Args: { "p_org": string }; Returns: Json
                           },
"coach_finder_reviews":
{ Args: { "p_org": string }; Returns: Json
                           },
"coach_finder_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"complete_course_lesson":
{ Args: { "p_lesson": string }; Returns: undefined
                           },
"complete_email":
{ Args: { "p_error"?: string,"p_id": string,"p_ok": boolean }; Returns: undefined
                           },
"complete_push":
{ Args: { "p_delivered"?: (string)[],"p_gone"?: (string)[],"p_id": string,"p_ok": boolean }; Returns: undefined
                           },
"complete_referral_reward":
{ Args: { "p_cents": number,"p_currency": string,"p_id": string,"p_org": string,"p_txn": string }; Returns: undefined
                           },
"complete_social_signup":
{ Args: { "p_account_type": string,"p_adult": boolean,"p_full_name": string,"p_invited"?: boolean,"p_referral_code"?: string,"p_terms": boolean }; Returns: undefined
                           },
"contract_cancel_date":
{ Args: { "p_contract": string,"p_on"?: string }; Returns: string
                           },
"convert_lead":
{ Args: { "p_lead": string }; Returns: string
                           },
"course_outline":
{ Args: { "p_course": string }; Returns: {
              "completed": boolean,"is_quiz": boolean,"lesson_id": string,"lesson_position": number,"lesson_title": string,"module_id": string,"module_position": number,"module_title": string,"unlock_at": string,"unlocked": boolean
            }[]
                           },
"create_broadcast":
{ Args: { "p_audience": string,"p_body": string,"p_group": string,"p_org": string,"p_scheduled_at": string }; Returns: string
                           },
"create_checkin_token":
{ Args: { "p_hash": string,"p_org": string }; Returns: string
                           },
"create_group_conversation":
{ Args: { "p_client_ids": (string)[],"p_kind": Database["public"]['Enums']["conversation_kind"],"p_org": string,"p_staff_ids": (string)[],"p_title": string }; Returns: string
                           },
"create_nutrition_draft":
{ Args: { "p_plan": string }; Returns: string
                           },
"create_nutrition_plan":
{ Args: { "p_description"?: string,"p_is_template"?: boolean,"p_name": string,"p_org": string }; Returns: string
                           },
"create_organization":
{ Args: { "p_focus"?: (string)[],"p_locale"?: string,"p_name": string,"p_slug": string,"p_timezone"?: string }; Returns: string
                           },
"create_personal_workspace":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"create_program_draft":
{ Args: { "p_program": string }; Returns: string
                           },
"create_progress_share":
{ Args: { "p_activities": boolean,"p_client": string,"p_days": number,"p_display_name": string,"p_label": string,"p_streak": boolean,"p_token_hash": string,"p_weight": boolean,"p_workouts": boolean }; Returns: string
                           },
"create_substitution":
{ Args: { "p_absent_member": string,"p_briefing": string,"p_cover_chat": boolean,"p_cover_checkins": boolean,"p_ends_at": string,"p_notice": Json,"p_notify_clients": boolean,"p_org": string,"p_starts_at": string,"p_substitute_member": string }; Returns: string
                           },
"create_support_ticket":
{ Args: { "p_body": string,"p_category": string,"p_message"?: string,"p_org": string,"p_priority": string,"p_subject": string }; Returns: string
                           },
"create_workout_program":
{ Args: { "p_description"?: string,"p_is_template"?: boolean,"p_name": string,"p_org": string }; Returns: string
                           },
"custom_domains_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"cycle_module_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"decide_nutrition_target_suggestion":
{ Args: { "p_accept": boolean,"p_id": string,"p_kcal"?: number }; Returns: undefined
                           },
"decide_training_adjustment":
{ Args: { "p_decision": string,"p_kind": string,"p_method": string,"p_note"?: string,"p_reason": string,"p_reps_max"?: number,"p_reps_min"?: number,"p_weight"?: number,"p_workout_exercise": string }; Returns: string
                           },
"decline_coach_request":
{ Args: { "p_reason": string,"p_request": string }; Returns: undefined
                           },
"delete_client":
{ Args: { "p_client": string }; Returns: {
              "bucket": string,"path": string
            }[]
                           },
"delete_cycle_data":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"delete_message":
{ Args: { "p_message": string }; Returns: string
                           },
"delete_my_coach_review":
{ Args: { "p_review": string }; Returns: undefined
                           },
"delete_recovery_data":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"delete_user_account":
{ Args: { "p_user": string }; Returns: undefined
                           },
"device_login_claim":
{ Args: { "p_id": string,"p_secret_hash": string }; Returns: Json
                           },
"device_login_decide":
{ Args: { "p_approve": boolean,"p_code": string }; Returns: string
                           },
"device_login_peek":
{ Args: { "p_code": string }; Returns: Json
                           },
"device_login_start":
{ Args: { "p_agent": string,"p_code": string,"p_secret_hash": string }; Returns: string
                           },
"duplicate_nutrition_plan":
{ Args: { "p_client"?: string,"p_is_template"?: boolean,"p_name": string,"p_plan": string }; Returns: string
                           },
"duplicate_workout_program":
{ Args: { "p_client"?: string,"p_is_template"?: boolean,"p_name": string,"p_program": string }; Returns: string
                           },
"edit_message":
{ Args: { "p_body": string,"p_message": string }; Returns: undefined
                           },
"end_coaching":
{ Args: { "p_reason": string,"p_request": string }; Returns: undefined
                           },
"end_contract":
{ Args: { "p_contract": string }; Returns: undefined
                           },
"end_substitution":
{ Args: { "p_id": string }; Returns: undefined
                           },
"enqueue_automation_runs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"enroll_free_course":
{ Args: { "p_course": string }; Returns: string
                           },
"ensure_direct_conversation":
{ Args: { "p_client": string }; Returns: string
                           },
"estimate_1rm":
{ Args: { "p_reps": number,"p_weight": number }; Returns: number
                           },
"expire_course_enrollments":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"finish_webhook_delivery":
{ Args: { "p_error": string,"p_id": string,"p_ok": boolean,"p_status": number }; Returns: undefined
                           },
"fridge_recipe_consume":
{ Args: { "p_org": string,"p_user": string }; Returns: string
                           },
"generate_due_checkins":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"generate_nutrition_target_suggestions":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"generate_report_drafts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"grant_social_consent":
{ Args: { "p_client": string,"p_consent": boolean,"p_name_mode": string,"p_photos": boolean,"p_quote": string,"p_strength": boolean,"p_training": boolean,"p_website"?: boolean,"p_weight": boolean }; Returns: undefined
                           },
"group_member_count":
{ Args: { "p_group": string }; Returns: number
                           },
"health_import":
{ Args: { "p_client": string,"p_measurements"?: Json,"p_workouts"?: Json }; Returns: Json
                           },
"health_share_candidates":
{ Args: { "p_client": string }; Returns: {
              "member_id": string,"name": string
            }[]
                           },
"import_personal_data":
{ Args: { "p_categories": (string)[],"p_request": string }; Returns: Json
                           },
"is_affiliate":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_slug_available":
{ Args: { "p_slug": string }; Returns: boolean
                           },
"issue_invoice":
{ Args: { "p_payment": string,"p_recipient": Json }; Returns: string
                           },
"lead_available_slots":
{ Args: { "p_from": string,"p_to": string,"p_token": string }; Returns: {
              "ends_at": string,"starts_at": string
            }[]
                           },
"lead_book_call":
{ Args: { "p_start": string,"p_token": string }; Returns: string
                           },
"lead_stats":
{ Args: { "p_org": string,"p_since": string }; Returns: Json
                           },
"league_board":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"league_join":
{ Args: { "p_nickname": string,"p_org": string }; Returns: undefined
                           },
"league_leave":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"link_coach_request":
{ Args: { "p_code": string,"p_request": string }; Returns: string
                           },
"live_pulse_ingest":
{ Args: { "p_bpm": number,"p_end": boolean,"p_hash": string,"p_started": string }; Returns: string
                           },
"log_event":
{ Args: { "p_action": string,"p_entity_id"?: string,"p_entity_type": string,"p_metadata"?: Json,"p_org": string }; Returns: undefined
                           },
"mark_achievements_seen":
{ Args: { "p_client": string }; Returns: undefined
                           },
"mark_all_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_conversation_read":
{ Args: { "p_conv": string }; Returns: undefined
                           },
"mark_library_read":
{ Args: { "p_ack"?: boolean,"p_item": string }; Returns: undefined
                           },
"mark_payment_failed":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"mark_referral_ineligible":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"marketplace_open":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"menu_scan_consume":
{ Args: { "p_org": string,"p_user": string }; Returns: string
                           },
"my_account_locked":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_ai_plan_draft_offered":
{ Args: { "p_org": string }; Returns: boolean
                           },
"my_banners":
{ Args: { "p_org": string }; Returns: Json
                           },
"my_chat_reply_consent_offer":
{ Args: { "p_org": string }; Returns: Json
                           },
"my_client_referral":
{ Args: { "p_create"?: boolean }; Returns: Json
                           },
"my_coach_request":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_coach_review":
{ Args: { "p_request": string }; Returns: Json
                           },
"my_devices":
{ Args: Record<PropertyKey, never>; Returns: {
              "browser": string,"current": boolean,"first_seen": string,"kind": string,"last_seen": string,"os": string,"session_id": string
            }[]
                           },
"my_entitlements":
{ Args: { "p_org": string }; Returns: Json
                           },
"my_fridge_recipe_status":
{ Args: { "p_org": string }; Returns: Json
                           },
"my_lab_ai_consent":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_menu_scan_status":
{ Args: { "p_org": string }; Returns: Json
                           },
"my_newsletter":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_onboarding":
{ Args: { "p_org": string }; Returns: Json
                           },
"my_org_features":
{ Args: { "p_org": string }; Returns: (string)[]
                           },
"my_permissions":
{ Args: { "p_org": string }; Returns: (string)[]
                           },
"my_personal_entitlements":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_referral_audience":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_referral_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_referrals":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"id": string,"ineligible_reason": string,"qualified_at": string,"reward_cents": number,"reward_currency": string,"rewarded_at": string,"status": string
            }[]
                           },
"my_signup_pending":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_unread_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "conversation_id": string,"unread": number
            }[]
                           },
"my_voice_checkin_offer":
{ Args: { "p_org": string }; Returns: Json
                           },
"newsletter_resubscribe":
{ Args: { "p_token": string }; Returns: boolean
                           },
"newsletter_unsubscribe":
{ Args: { "p_token": string }; Returns: boolean
                           },
"notify_payment_failed":
{ Args: { "p_contract": string }; Returns: undefined
                           },
"nutrition_version_on":
{ Args: { "p_date": string,"p_plan": string }; Returns: string
                           },
"oauth_providers_enabled":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"org_coach_reviews":
{ Args: { "p_org": string }; Returns: Json
                           },
"org_online_payments_ready":
{ Args: { "p_org": string }; Returns: boolean
                           },
"org_report":
{ Args: { "p_from": string,"p_org": string,"p_to": string }; Returns: Json
                           },
"partner_accept":
{ Args: { "p_code": string }; Returns: string
                           },
"partner_cheer":
{ Args: { "p_partner": string }; Returns: boolean
                           },
"partner_my_code":
{ Args: { "p_new"?: boolean }; Returns: string
                           },
"partner_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"passkey_login_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"payment_stats":
{ Args: { "p_from": string,"p_org": string,"p_to": string }; Returns: Json
                           },
"peek_invitation":
{ Args: { "p_token": string }; Returns: {
              "expired": boolean,"organization_name": string,"role": Database["public"]['Enums']["org_role"],"used": boolean
            }[]
                           },
"personal_checkout_price":
{ Args: { "p_interval": Database["public"]['Enums']["plan_interval"],"p_plan": string }; Returns: {
              "amount_cents": number,"currency": string,"stripe_price_id": string
            }[]
                           },
"poll_results":
{ Args: { "p_poll": string }; Returns: {
              "mine": boolean,"option_idx": number,"votes": number
            }[]
                           },
"process_automation_runs":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"process_challenges":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"process_coach_feedback":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"process_contract_lifecycle":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"process_due_broadcasts":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"process_leagues":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"process_substitutions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"program_version_on":
{ Args: { "p_date": string,"p_program": string }; Returns: string
                           },
"promo_code_preview":
{ Args: { "p_code": string,"p_livemode": boolean }; Returns: Json
                           },
"propose_request_slot":
{ Args: { "p_meeting_url": string,"p_minutes": number,"p_note": string,"p_request": string,"p_starts": string }; Returns: undefined
                           },
"provision_package_booking":
{ Args: { "p_amount_cents": number,"p_booking": string,"p_invite_hash": string,"p_invoice"?: string,"p_payment_intent"?: string,"p_session": string,"p_subscription"?: string }; Returns: Json
                           },
"public_coach_site":
{ Args: { "p_slug": string }; Returns: Json
                           },
"public_coach_testimonials":
{ Args: { "p_slug": string }; Returns: {
              "body": string,"display_name": string,"published_at": string
            }[]
                           },
"public_lead_form":
{ Args: { "p_form_slug": string,"p_org_slug": string }; Returns: Json
                           },
"public_lead_forms":
{ Args: { "p_org_slug": string }; Returns: {
              "slug": string,"title": string
            }[]
                           },
"public_lead_quiz":
{ Args: { "p_slug": string }; Returns: Json
                           },
"public_progress_share":
{ Args: { "p_token": string }; Returns: Json
                           },
"public_results_seal":
{ Args: { "p_slug": string }; Returns: Json
                           },
"public_site_extras":
{ Args: { "p_slug": string }; Returns: Json
                           },
"public_status_history":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"publish_nutrition_version":
{ Args: { "p_effective_from"?: string,"p_note"?: string,"p_version": string }; Returns: undefined
                           },
"publish_program_version":
{ Args: { "p_effective_from"?: string,"p_note"?: string,"p_version": string }; Returns: undefined
                           },
"purge_api_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"purge_import_jobs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"reassign_client":
{ Args: { "p_client": string,"p_member": string,"p_mode": string }; Returns: undefined
                           },
"record_payment":
{ Args: { "p_method": Database["public"]['Enums']["payment_method"],"p_paid_at"?: string,"p_payment": string,"p_reference"?: string }; Returns: undefined
                           },
"record_refund":
{ Args: { "p_amount_cents": number,"p_payment": string }; Returns: undefined
                           },
"record_signup_source":
{ Args: { "p_source": string,"p_utm_campaign"?: string,"p_utm_medium"?: string,"p_utm_source"?: string }; Returns: undefined
                           },
"recovery_ingest":
{ Args: { "p_day": string,"p_hash": string,"p_hrv": number,"p_rhr": number,"p_sleep": number }; Returns: string
                           },
"recovery_module_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"recovery_token_status":
{ Args: { "p_client": string }; Returns: {
              "created_at": string,"last_used_at": string
            }[]
                           },
"referral_code_bonus":
{ Args: { "p_code": string }; Returns: number
                           },
"referral_due_rewards":
{ Args: { "p_limit"?: number }; Returns: {
              "amount_cents": number,"currency": string,"referral_id": string,"referred_stripe_customer_id": string,"referrer_user_id": string,"reward_org_id": string,"stripe_customer_id": string
            }[]
                           },
"refresh_nutrition_target_suggestion":
{ Args: { "p_client": string }; Returns: string
                           },
"register_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_label"?: string,"p_p256dh": string }; Returns: undefined
                           },
"release_unpaid_appointments":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"remove_conversation_member":
{ Args: { "p_conv": string,"p_user": string }; Returns: undefined
                           },
"renew_contract":
{ Args: { "p_contract": string,"p_months": number }; Returns: string
                           },
"reopen_payment":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"reply_coach_review":
{ Args: { "p_reply": string,"p_review": string }; Returns: undefined
                           },
"reply_promise":
{ Args: { "p_org": string }; Returns: number
                           },
"reply_support_ticket":
{ Args: { "p_body": string,"p_message"?: string,"p_ticket": string }; Returns: boolean
                           },
"report_coach_review":
{ Args: { "p_reason": string,"p_review": string }; Returns: undefined
                           },
"request_checkin":
{ Args: { "p_client": string,"p_due": string,"p_template": string }; Returns: string
                           },
"request_coach":
{ Args: { "p_consent": boolean,"p_message": string,"p_org": string }; Returns: string
                           },
"request_course_purchase":
{ Args: { "p_course": string }; Returns: string
                           },
"request_social_consent":
{ Args: { "p_client": string }; Returns: string
                           },
"request_testimonial":
{ Args: { "p_client": string }; Returns: string
                           },
"respond_request_slot":
{ Args: { "p_accept": boolean,"p_request": string }; Returns: undefined
                           },
"results_seal_preview":
{ Args: { "p_org": string }; Returns: Json
                           },
"revoke_device":
{ Args: { "p_session": string }; Returns: boolean
                           },
"revoke_other_devices":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"revoke_progress_share":
{ Args: { "p_id": string }; Returns: boolean
                           },
"revoke_recovery_app_token":
{ Args: { "p_client": string }; Returns: undefined
                           },
"revoke_recovery_token":
{ Args: { "p_client": string }; Returns: undefined
                           },
"revoke_widget_tokens":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"run_retention":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"run_retention_support":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"save_checkin_template":
{ Args: { "p_description": string,"p_name": string,"p_org": string,"p_questions": Json,"p_template": string }; Returns: string
                           },
"save_nutrition_structure":
{ Args: { "p_structure": Json,"p_version": string }; Returns: undefined
                           },
"save_program_structure":
{ Args: { "p_structure": Json,"p_version": string }; Returns: undefined
                           },
"save_substitution_handover":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"search_base_foods":
{ Args: { "p_lang"?: string,"p_limit"?: number,"p_q": string }; Returns: {
              "carbs_g": number,"curated": boolean,"fat_g": number,"fiber_g": number,"id": string,"kcal": number,"micros": Json,"name": string,"portions": Json,"protein_g": number,"source_code": string,"unit": Database["public"]['Enums']["food_unit"]
            }[]
                           },
"search_brand_foods":
{ Args: { "p_lang"?: string,"p_limit"?: number,"p_q": string }; Returns: {
              "barcode": string,"brand": string,"carbs_g": number,"fat_g": number,"fiber_g": number,"kcal": number,"name": string,"protein_g": number,"serving_label": string,"serving_size": number,"unit": Database["public"]['Enums']["food_unit"]
            }[]
                           },
"self_tracking_signup_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"send_contract":
{ Args: { "p_body": string,"p_contract": string }; Returns: string
                           },
"send_webhook_test":
{ Args: { "p_endpoint": string }; Returns: string
                           },
"set_client_avatar":
{ Args: { "p_client": string,"p_file": string }; Returns: string
                           },
"set_client_bank_min":
{ Args: { "p_client": string,"p_lock": boolean,"p_unit": string,"p_value": number }; Returns: undefined
                           },
"set_client_nutrition_goals":
{ Args: { "p_client": string,"p_goals": Json }; Returns: undefined
                           },
"set_conversation_muted":
{ Args: { "p_conv": string,"p_muted": boolean }; Returns: undefined
                           },
"set_daily_check":
{ Args: { "p_client": string,"p_day"?: string,"p_kind": string,"p_value": number }; Returns: undefined
                           },
"set_my_newsletter":
{ Args: { "p_opt_out": boolean }; Returns: undefined
                           },
"set_own_birth_date":
{ Args: { "p_client": string,"p_date": string }; Returns: undefined
                           },
"set_recovery_app_token":
{ Args: { "p_client": string,"p_hash": string }; Returns: undefined
                           },
"set_recovery_token":
{ Args: { "p_client": string,"p_hash": string }; Returns: undefined
                           },
"set_testimonial_status":
{ Args: { "p_id": string,"p_status": string }; Returns: undefined
                           },
"set_widget_token":
{ Args: { "p_client": string,"p_hash": string }; Returns: boolean
                           },
"sign_goal_contract":
{ Args: { "p_id": string,"p_name": string }; Returns: undefined
                           },
"skip_pulse":
{ Args: { "p_id": string }; Returns: undefined
                           },
"staff_set_booking":
{ Args: { "p_class": string,"p_client": string,"p_status": string }; Returns: undefined
                           },
"start_package_booking":
{ Args: { "p_adult": boolean,"p_contract_body": string,"p_early_start": boolean,"p_email": string,"p_first_name": string,"p_last_name": string,"p_locale": string,"p_package": string,"p_phone": string,"p_privacy": boolean,"p_secret_hash": string,"p_slug": string,"p_terms": boolean }; Returns: string
                           },
"studio_check_in":
{ Args: { "p_class"?: string,"p_hash": string,"p_location": string }; Returns: Json
                           },
"studio_stats":
{ Args: { "p_days"?: number,"p_org": string }; Returns: {
              "attended": number,"booked": number,"classes": number,"location_id": string,"location_name": string,"no_show": number,"unique_clients": number,"visits": number
            }[]
                           },
"submit_checkin":
{ Args: { "p_answers": Json,"p_call_requested": boolean,"p_checkin": string,"p_final": boolean,"p_note": string }; Returns: undefined
                           },
"submit_coach_review":
{ Args: { "p_body": string,"p_rating": number,"p_request": string,"p_show_name": boolean }; Returns: string
                           },
"submit_contact_request":
{ Args: { "p_consent": boolean,"p_email": string,"p_message": string,"p_name": string,"p_topic": string }; Returns: undefined
                           },
"submit_course_quiz":
{ Args: { "p_answers": Json,"p_lesson": string }; Returns: Json
                           },
"submit_lead":
{ Args: { "p_adult": boolean,"p_answers": Json,"p_email": string,"p_first_name": string,"p_form_slug": string,"p_last_name": string,"p_org_slug": string,"p_phone": string,"p_privacy_consent": boolean,"p_referral"?: string,"p_source"?: string }; Returns: Json
                           },
"submit_lead_quiz":
{ Args: { "p_answers": Json,"p_email": string,"p_first_name": string,"p_last_name": string,"p_message": string,"p_phone": string,"p_privacy_consent": boolean,"p_slug": string }; Returns: undefined
                           },
"submit_site_contact":
{ Args: { "p_email": string,"p_first_name": string,"p_last_name": string,"p_message": string,"p_phone": string,"p_privacy_consent": boolean,"p_ref"?: string,"p_slug": string }; Returns: undefined
                           },
"submit_site_waitlist":
{ Args: { "p_email": string,"p_first_name": string,"p_goal": string,"p_privacy_consent": boolean,"p_ref"?: string,"p_slug": string }; Returns: number
                           },
"submit_testimonial":
{ Args: { "p_body": string,"p_client": string,"p_consent": boolean,"p_name_mode": string }; Returns: undefined
                           },
"substitution_clients":
{ Args: { "p_id": string }; Returns: {
              "client_id": string,"conversation_id": string,"first_name": string,"last_name": string,"open_checkins": number,"unread": number
            }[]
                           },
"substitution_summary":
{ Args: { "p_id": string }; Returns: {
              "checkins_reviewed": number,"feedback_given": number,"messages_sent": number
            }[]
                           },
"success_gallery_preview":
{ Args: { "p_org": string }; Returns: Json
                           },
"sync_achievements":
{ Args: { "p_client": string }; Returns: number
                           },
"sync_due_checkins":
{ Args: { "p_client": string }; Returns: number
                           },
"system_notice":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"system_watch_metrics":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"toggle_wish_vote":
{ Args: { "p_wish": string }; Returns: Json
                           },
"touch_device":
{ Args: { "p_browser": string,"p_kind": string,"p_os": string }; Returns: boolean
                           },
"update_conversation":
{ Args: { "p_archived": boolean,"p_conv": string,"p_read_receipts": boolean,"p_title": string }; Returns: undefined
                           },
"voice_checkin_advertised":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"voice_checkin_consume":
{ Args: { "p_checkin": string,"p_user": string }; Returns: string
                           },
"voice_checkin_save":
{ Args: { "p_checkin": string,"p_filled": (string)[],"p_points": (string)[],"p_summary": string,"p_transcript": string,"p_user": string }; Returns: boolean
                           },
"voice_checkin_status":
{ Args: { "p_org": string }; Returns: string
                           },
"void_payment":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"widget_action":
{ Args: { "p_date": string,"p_done": boolean,"p_habit": string,"p_hash": string,"p_kind": string,"p_ml": number }; Returns: string
                           },
"withdraw_contract":
{ Args: { "p_contract": string }; Returns: undefined
                           },
"withdraw_social_consent":
{ Args: { "p_client": string }; Returns: undefined
                           },
"withdraw_testimonial":
{ Args: { "p_client": string }; Returns: undefined
                           },
"year_in_review":
{ Args: { "p_client": string,"p_year": number }; Returns: {
              "label": string,"metric": string,"value": number
            }[]
                           }
          }
          Enums: {
            "appointment_kind": "training"|"checkin"|"coaching_call"|"consultation"|"custom","appointment_location": "in_person"|"video"|"phone","appointment_status": "scheduled"|"cancelled"|"completed"|"no_show","automation_run_status": "pending"|"running"|"done"|"skipped"|"failed","automation_trigger": "client_joined"|"invitation_pending"|"checkin_due"|"checkin_overdue"|"plan_assigned"|"plan_starts"|"contract_ending"|"appointment_upcoming"|"payment_failed"|"coaching_completed"|"client_inactive"|"client_birthday"|"coaching_anniversary","billing_interval": "one_time"|"monthly"|"quarterly"|"yearly","checkin_question_kind": "number"|"scale"|"short_text"|"long_text"|"yes_no"|"single_choice"|"multi_choice"|"photo"|"file","checkin_status": "open"|"submitted"|"reviewed"|"completed","client_status": "prospect"|"invited"|"onboarding"|"active"|"paused"|"cancelled"|"completed"|"archived","contract_status": "draft"|"pending"|"active"|"cancelled"|"ended"|"void","conversation_kind": "direct"|"group"|"announcement","equipment_type": "barbell"|"dumbbell"|"cable"|"machine"|"bodyweight"|"kettlebell"|"band"|"smith_machine"|"trx"|"other","exercise_measure": "reps_weight"|"reps"|"time"|"distance"|"time_distance","file_purpose": "checkin"|"checkin_feedback"|"progress_photo"|"message"|"document"|"video_analysis"|"screen_recording"|"lab_report"|"meal_photo"|"avatar","food_unit": "g"|"ml","invoice_correction_kind": "cancellation"|"refund","lead_status": "new"|"contacted"|"call_scheduled"|"offer_sent"|"won"|"rejected"|"waitlist","library_audience": "all_clients"|"selected"|"team","library_kind": "file"|"article"|"link"|"video","library_status": "draft"|"published"|"archived","meal_slot": "breakfast"|"lunch"|"dinner"|"snack"|"snack_2"|"snack_3"|"pre_workout"|"post_workout"|"other","member_status": "invited"|"active"|"suspended"|"removed","message_kind": "text"|"voice"|"image"|"video"|"file"|"system","message_link_type": "workout_program"|"nutrition_plan"|"checkin","muscle_group": "chest"|"back"|"shoulders"|"biceps"|"triceps"|"forearms"|"quadriceps"|"hamstrings"|"glutes"|"calves"|"abs"|"full_body"|"mobility"|"cardio"|"rehab_general","org_role": "owner"|"coach"|"assistant_coach"|"staff"|"nutrition_coach"|"client"|"prospect","org_status": "active"|"suspended"|"deleted","payment_method": "stripe"|"bank_transfer"|"cash"|"card_terminal"|"paypal"|"other","payment_status": "open"|"paid"|"failed"|"refunded"|"partially_refunded"|"void","plan_interval": "month"|"year","set_type": "warmup"|"work"|"drop"|"cluster"|"rest_pause"|"amrap"|"backoff","subscription_status": "trialing"|"active"|"past_due"|"unpaid"|"canceled"|"incomplete"|"incomplete_expired"|"paused"|"expired"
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
            "appointment_kind": ["training", "checkin", "coaching_call", "consultation", "custom"],"appointment_location": ["in_person", "video", "phone"],"appointment_status": ["scheduled", "cancelled", "completed", "no_show"],"automation_run_status": ["pending", "running", "done", "skipped", "failed"],"automation_trigger": ["client_joined", "invitation_pending", "checkin_due", "checkin_overdue", "plan_assigned", "plan_starts", "contract_ending", "appointment_upcoming", "payment_failed", "coaching_completed", "client_inactive", "client_birthday", "coaching_anniversary"],"billing_interval": ["one_time", "monthly", "quarterly", "yearly"],"checkin_question_kind": ["number", "scale", "short_text", "long_text", "yes_no", "single_choice", "multi_choice", "photo", "file"],"checkin_status": ["open", "submitted", "reviewed", "completed"],"client_status": ["prospect", "invited", "onboarding", "active", "paused", "cancelled", "completed", "archived"],"contract_status": ["draft", "pending", "active", "cancelled", "ended", "void"],"conversation_kind": ["direct", "group", "announcement"],"equipment_type": ["barbell", "dumbbell", "cable", "machine", "bodyweight", "kettlebell", "band", "smith_machine", "trx", "other"],"exercise_measure": ["reps_weight", "reps", "time", "distance", "time_distance"],"file_purpose": ["checkin", "checkin_feedback", "progress_photo", "message", "document", "video_analysis", "screen_recording", "lab_report", "meal_photo", "avatar"],"food_unit": ["g", "ml"],"invoice_correction_kind": ["cancellation", "refund"],"lead_status": ["new", "contacted", "call_scheduled", "offer_sent", "won", "rejected", "waitlist"],"library_audience": ["all_clients", "selected", "team"],"library_kind": ["file", "article", "link", "video"],"library_status": ["draft", "published", "archived"],"meal_slot": ["breakfast", "lunch", "dinner", "snack", "snack_2", "snack_3", "pre_workout", "post_workout", "other"],"member_status": ["invited", "active", "suspended", "removed"],"message_kind": ["text", "voice", "image", "video", "file", "system"],"message_link_type": ["workout_program", "nutrition_plan", "checkin"],"muscle_group": ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs", "full_body", "mobility", "cardio", "rehab_general"],"org_role": ["owner", "coach", "assistant_coach", "staff", "nutrition_coach", "client", "prospect"],"org_status": ["active", "suspended", "deleted"],"payment_method": ["stripe", "bank_transfer", "cash", "card_terminal", "paypal", "other"],"payment_status": ["open", "paid", "failed", "refunded", "partially_refunded", "void"],"plan_interval": ["month", "year"],"set_type": ["warmup", "work", "drop", "cluster", "rest_pause", "amrap", "backoff"],"subscription_status": ["trialing", "active", "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused", "expired"]
          }
        }
} as const
