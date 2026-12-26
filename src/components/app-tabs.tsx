import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { FontFamily, Paint } from '@/constants/theme';
import { usePortalAccess } from '@/lib/api/portal';
import { strings } from '@/lib/strings';

// The system's own tab bar and symbols: Liquid Glass on iPhone, Material on Android.
export default function AppTabs() {
  const { isStaff } = usePortalAccess();
  return (
    <NativeTabs
      backgroundColor={Paint.ink}
      indicatorColor={Paint.yellow}
      iconColor={{ default: Paint.white, selected: Paint.ink }}
      tintColor={Paint.yellow}
      labelStyle={{
        default: { color: Paint.white, fontFamily: FontFamily[500] },
        selected: { color: Paint.yellow, fontFamily: FontFamily[700] },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{strings.tabs.explore}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tickets">
        <NativeTabs.Trigger.Label>{strings.tabs.tickets}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'ticket', selected: 'ticket.fill' }} md="confirmation_number" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="create" hidden={!isStaff}>
        <NativeTabs.Trigger.Label>{strings.tabs.create}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="plus" md="add" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="clubs">
        <NativeTabs.Trigger.Label>{strings.tabs.clubs}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="groups" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>{strings.tabs.profile}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'circle.grid.2x1', selected: 'circle.grid.2x1.fill' }} md="workspaces" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
