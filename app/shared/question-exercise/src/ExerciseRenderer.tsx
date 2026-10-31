// ExerciseRenderer — HOST: exercise question → resolve renderer theo type
// (LOUD khi thiếu — không silent default) → render Component. Responsive-first
// (policy question/: một component tự co giãn, không nhân bản mobile).
import { registerAllExerciseRenderers } from './renderers/registerAll';
import { resolveExerciseRenderer, type ExerciseRendererProps } from './registry';

export function ExerciseRenderer(props: ExerciseRendererProps) {
  const { question } = props;
  registerAllExerciseRenderers(); // idempotent — host tự đảm bảo registry đầy
  const def = resolveExerciseRenderer(question.type); // loud-fail
  const Component = def.Component;
  if (!Component) {
    throw new Error(`exercise renderer ${question.type} chưa cắm Component`);
  }
  return (
    <Component
      question={question}
      value={props.value}
      onChange={props.onChange}
      disabled={props.disabled}
    />
  );
}
