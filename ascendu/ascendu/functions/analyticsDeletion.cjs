// Called after account cleanup. Keep the management token in Secret Manager,
// separate from Vercel's public ingestion tokens and the client build.
async function eraseAnalytics(choices,projects,request=fetch) {
  for (const environment of ['development','production']) {
    const id=choices?.[environment]?.id;
    if (!/^lumora_[a-f0-9-]{36}$/.test(id)) continue;
    const project=projects?.[environment];
    if (!['us','eu'].includes(project?.region) || !/^\d+$/.test(project.id) || !project.token)
      throw new Error('Analytics deletion project unavailable');
    const base='https://'+project.region+'.posthog.com/api/projects/'+project.id+'/persons/';
    async function call(path,method='GET') {
      const response=await request(base+path,{method,redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+project.token}});
      if (!response.ok && !(method==='DELETE' && response.status===404))
        throw new Error('Analytics erasure request failed');
      return response;
    }
    const {results}=await (await call('?distinct_id='+encodeURIComponent(id))).json();
    if (!Array.isArray(results)) throw new Error('Invalid person lookup');
    for (const person of results) {
      if (!person.distinct_ids?.includes(id) || !/^[a-f\d-]+$/i.test(person.id)) throw new Error('Unexpected person');
      await call(person.id+'/?delete_events=true','DELETE');
    }
  }
}
module.exports={eraseAnalytics};
