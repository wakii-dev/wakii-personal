import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { SKILL_INSTALL_PROVIDERS } from '../../../../../shared/skills/installation/skill-install-providers'
import type { DiscoveredSkill } from '../../../../../shared/skills/discovery/skills'
import type { SkillDuplicateWarning } from './skill-duplicate-warning'

// Forms tách từ ManageSkillSettingsPane (max-lines): form TẠO skill mới +
// modal EDIT skill home. Giữ nguyên DOM/data-* để tests click luồng thật.

export type CatalogState = { enabled: boolean; source: 'bundled' | 'installed' }

export type ManagedSkill = DiscoveredSkill & CatalogState

export const PROVIDER_NAMES: Record<string, string> = Object.fromEntries(
  SKILL_INSTALL_PROVIDERS.map((entry) => [entry.id as string, entry.displayName])
)

export function parseSkillBody(markdown: string): { description: string; content: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(markdown)
  const frontmatter = match?.[1] ?? ''
  const description = /^description:\s*"?(.*?)"?\s*$/m.exec(frontmatter)?.[1] ?? ''
  return { description, content: markdown.slice(match?.[0].length ?? 0).trim() }
}

export function skillFrontmatterPreview(
  name: string,
  description: string,
  content: string
): string {
  const quoted = description.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `---\nname: ${name}\ndescription: "${quoted}"\n---\n\n${content.trim()}\n`
}

export function SkillCreateForm(props: {
  name: string
  description: string
  content: string
  onNameChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onContentChange: (value: string) => void
  error: string | null
  duplicate: SkillDuplicateWarning | null
  onCreate: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border/60 p-3"
      data-skill-create-form=""
    >
      <Input
        value={props.name}
        onChange={(event) => props.onNameChange(event.target.value)}
        placeholder={t('settings.manageSkill.namePlaceholder', 'skill-name (kebab-case)')}
        data-create-name=""
        className="h-8 text-[13px]"
      />
      <Input
        value={props.description}
        onChange={(event) => props.onDescriptionChange(event.target.value)}
        placeholder={t('settings.manageSkill.descriptionPlaceholder', 'Description')}
        data-create-description=""
        className="h-8 text-[13px]"
      />
      <Textarea
        value={props.content}
        onChange={(event) => props.onContentChange(event.target.value)}
        rows={6}
        placeholder={t('settings.manageSkill.contentPlaceholder', 'Markdown instructions…')}
        data-create-content=""
        className="font-mono text-xs"
      />
      {props.duplicate ? (
        <p className="text-xs text-status-warning-text" data-duplicate-warning="">
          {props.duplicate.kind === 'name'
            ? t('settings.manageSkill.duplicateName', 'A skill named “{{name}}” already exists.', {
                name: props.duplicate.existing
              })
            : t(
                'settings.manageSkill.duplicateDescription',
                '“{{name}}” has a similar description — check for duplicate skills.',
                { name: props.duplicate.existing }
              )}
        </p>
      ) : null}
      {props.error ? (
        <p className="text-xs text-destructive" data-create-error="">
          {props.error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          data-create-submit=""
          disabled={
            props.duplicate !== null || props.name.trim() === '' || props.content.trim() === ''
          }
          onClick={props.onCreate}
        >
          {t('settings.manageSkill.createSubmit', 'Create skill')}
        </Button>
      </div>
    </div>
  )
}

export function SkillEditDialog(props: {
  name: string | null
  description: string
  content: string
  original: string
  onDescriptionChange: (value: string) => void
  onContentChange: (value: string) => void
  onClose: () => void
  onSave: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open={props.name !== null} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent data-skill-editor="">
        <DialogHeader>
          <DialogTitle data-edit-name="">
            {t('settings.manageSkill.editTitle', 'Edit skill — {{name}}', { name: props.name })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'settings.manageSkill.editDescription',
              'Saved to the canonical root and re-synced to provider placements.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Input
            value={props.description}
            onChange={(event) => props.onDescriptionChange(event.target.value)}
            placeholder={t('settings.manageSkill.descriptionPlaceholder', 'Description')}
            data-edit-description=""
            className="h-8 text-[13px]"
          />
          <Textarea
            value={props.content}
            onChange={(event) => props.onContentChange(event.target.value)}
            rows={10}
            data-edit-content=""
            className="font-mono text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <pre
              data-diff-old=""
              className="scrollbar-sleek max-h-40 overflow-auto rounded bg-muted/50 p-2 text-[11px] text-muted-foreground"
            >
              {props.original}
            </pre>
            <pre
              data-diff-new=""
              className="scrollbar-sleek max-h-40 overflow-auto rounded bg-muted/50 p-2 text-[11px]"
            >
              {props.name
                ? skillFrontmatterPreview(props.name, props.description, props.content)
                : ''}
            </pre>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={props.onClose}>
            {t('settings.manageSkill.cancel', 'Cancel')}
          </Button>
          <Button type="button" size="sm" data-save-edit="" onClick={props.onSave}>
            {t('settings.manageSkill.save', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
