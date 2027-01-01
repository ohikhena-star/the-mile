import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs } from '@/components/ui';
import { ContentModule } from './omeu/ContentModule';
import { SalesModule } from './omeu/SalesModule';
import { AdsModule, ClinicsModule, GrantsModule, NetworkingModule, TeamModule } from './omeu/OperationsModules';

type Omeutab = 'content' | 'sales' | 'grants' | 'clinics' | 'networking' | 'team' | 'ads';

export function OmeuHQ() {
  const [params, setParams] = useSearchParams();
  const initial = (params.get('tab') as Omeutab) || 'sales';
  const [tab, setTab] = useState<Omeutab>(initial);

  function select(v: Omeutab) {
    setTab(v);
    setParams(v === 'sales' ? {} : { tab: v });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Omeu HQ"
        subtitle="Business workspace: content, sales CRM, grants, Product Clinics, networking, team & paid ads"
      />

      <Tabs
        value={tab}
        onChange={select}
        options={[
          { value: 'sales', label: 'Sales & CRM' },
          { value: 'content', label: 'Content & Marketing' },
          { value: 'grants', label: 'Grants' },
          { value: 'clinics', label: 'Product Clinics' },
          { value: 'networking', label: 'Networking' },
          { value: 'team', label: 'Team Expansion' },
          { value: 'ads', label: 'Paid Ads' },
        ]}
      />

      {tab === 'sales' && <SalesModule />}
      {tab === 'content' && <ContentModule />}
      {tab === 'grants' && <GrantsModule />}
      {tab === 'clinics' && <ClinicsModule />}
      {tab === 'networking' && <NetworkingModule />}
      {tab === 'team' && <TeamModule />}
      {tab === 'ads' && <AdsModule />}
    </div>
  );
}
