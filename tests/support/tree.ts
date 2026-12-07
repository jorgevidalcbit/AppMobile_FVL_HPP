/**
 * Helpers to look into the rendered tree for what the queries by role cannot reach: Testing Library
 * only finds by role the elements that are «accessible», and a notice that groups an icon and a
 * text is a plain container with the role `alert` (the screen reader announces it as soon as it
 * appears). These helpers read the props that the component really sets.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

// Lo mínimo que se usa de un elemento del árbol (el que devuelve `getByTestId`).
export type TreeNode = {
  readonly props: Readonly<Record<string, unknown>>;
  readonly parent: TreeNode | null;
  queryAll(predicate: (node: TreeNode) => boolean): TreeNode[];
};

// Elementos con `accessibilityRole="alert"` dentro de `root` (o el mismo `root`).
export const alertsIn = (root: TreeNode): readonly TreeNode[] => {
  const isAlert = (node: TreeNode): boolean => node.props['accessibilityRole'] === 'alert';
  return isAlert(root) ? [root] : root.queryAll(isAlert);
};

// Alto mínimo que declara el elemento o el primero de sus ascendientes que lo declare: el botón de
// Paper pone `style` en su envoltura exterior y el `testID` en el área táctil de dentro.
export const minHeightOf = (node: TreeNode): number | undefined => {
  for (let current: TreeNode | null = node; current !== null; current = current.parent) {
    const style = StyleSheet.flatten(current.props['style'] as StyleProp<ViewStyle>) as
      ViewStyle | undefined;
    if (typeof style?.minHeight === 'number') {
      return style.minHeight;
    }
  }
  return undefined;
};
