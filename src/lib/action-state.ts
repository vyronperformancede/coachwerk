export type FieldErrors = Record<string, string>;
export interface ActionState {
  ok?: boolean;
  error?: string;
  fieldErrors?: FieldErrors;
  message?: string;
  data?: Record<string, string>;
}
export const initialState: ActionState = {};
