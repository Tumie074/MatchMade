MERGE (org:Organisation {name: 'Example Technology'}) SET org.org_type = 'employer'
MERGE (src:Source {url: 'https://example.org/careers'})
  SET src.name = 'Example official careers page', src.trusted = true
MERGE (f:FieldOfStudy {code: 'ICT', name: 'Information Technology'})
MERGE (q:QualificationLevel {nqf_level: 6, name: 'NQF Level 6'})
MERGE (sk:Skill {code: 'SQL', name: 'SQL'})
MERGE (o:Opportunity {id: '11111111-1111-4111-8111-111111111111'})
  SET o.type = 'internship', o.title = 'Data Analyst Intern', o.status = 'live',
      o.closes_on = date('2027-03-31'), o.official_url = 'https://example.org/careers/data-intern'
MERGE (v:AdvertVersion {opportunity_id: o.id, version: 1})
  SET v.verified_on = date(), v.extracted_at = datetime()
MERGE (r:Rule {id: 'rule-001'})
  SET r.kind = 'eligibility', r.operator = 'gte', r.min_average = 60.0,
      r.confidence = 0.95, r.reviewed = true
MERGE (o)-[:OFFERED_BY]->(org)
MERGE (o)-[:HAS_VERSION]->(v)
MERGE (o)-[:CURRENT_VERSION]->(v)
MERGE (v)-[:SOURCED_FROM]->(src)
MERGE (v)-[:HAS_RULE]->(r)
MERGE (r)-[:ON_FIELD]->(f)
MERGE (r)-[:MIN_LEVEL]->(q)
MERGE (r)-[:REQUIRES_SKILL]->(sk);

MATCH (o:Opportunity {id: '11111111-1111-4111-8111-111111111111'})
RETURN o.id, o.title, o.status;
