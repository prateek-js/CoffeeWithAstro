/**
 * Barrel for the shared admin UI kit (Task 4 of the admin portal UI
 * cleanup). The admin pages import from here; the components wrap the
 * existing `components/ui/` primitives and theme tokens rather than
 * restyling them.
 */
export { AdminPageHeader, type AdminBreadcrumb, type AdminPageHeaderProps } from "./AdminPageHeader";
export { AdminSection, type AdminSectionProps } from "./AdminSection";
export { AdminTable, type AdminColumn, type AdminTableProps } from "./AdminTable";
export { FormField, type FormFieldProps } from "./FormField";
export { Notice, type NoticeProps, type NoticeTone } from "./Notice";
export { EmptyState, type EmptyStateProps } from "./EmptyState";
export { PageLoading, type PageLoadingProps } from "./PageLoading";
export { ConfirmDialog, type ConfirmDialogProps } from "./ConfirmDialog";
export {
  StatusBadge,
  STATUS_BADGE_VARIANTS,
  type AdminStatus,
  type StatusBadgeProps,
} from "./StatusBadge";
