// An amount in the mono font with its thousands separator in the body font. In IBM Plex Mono a
// no-break space is a full digit wide, so « 9 300 520 » read as three numbers; in Plex Sans it is
// about a quarter of an em. Nested inside a Text that sets the mono font.
import { Fragment } from 'react';
import { StyleSheet, Text } from 'react-native';
import { family } from './fonts';
import { fcfaGroups } from './format';

export function Amount({ value }: { value: number }) {
  return fcfaGroups(value).map((group, i) => (
    <Fragment key={i}>
      {i > 0 && <Gap />}
      {group}
    </Fragment>
  ));
}

/** A no-break space in the body font, for the other spaces of a mono line (« Hier : », « FCFA »). */
export function Gap() {
  return <Text style={styles.sep}>{'\u00a0'}</Text>;
}

const styles = StyleSheet.create({ sep: { fontFamily: family.body, fontWeight: '400' } });
