import path from 'path';

/**
 * The component ID for a source file. The same file always gets the same ID
 * within one project, so the panel can match a component across reloads.
 */
export function getStableId(id: string, root: string): string {
    const relPath = path.relative(root, id);
    let hash = 0;
    for (let i = 0; i < relPath.length; i++) {
        hash = ((hash << 5) - hash) + relPath.charCodeAt(i);
        hash |= 0;
    }
    return `svt-${Math.abs(hash).toString(36)}`;
}
