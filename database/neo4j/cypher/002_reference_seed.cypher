// Minimal development examples from the setup guide; extend with a reviewed catalogue.
MERGE (:Province {code: 'GP', name: 'Gauteng'});
MERGE (:Province {code: 'NW', name: 'North West'});
MERGE (gp:Province {code: 'GP'})
MERGE (jhb:Area {code: 'JHB', name: 'Johannesburg'})
MERGE (jhb)-[:IN_PROVINCE]->(gp);

UNWIND range(4, 10) AS level
MERGE (:QualificationLevel {nqf_level: level, name: 'NQF Level ' + toString(level)});

UNWIND [
  {code: 'cv', name: 'Curriculum vitae'},
  {code: 'certified_id_copy', name: 'Certified ID copy'},
  {code: 'transcript', name: 'Academic transcript'},
  {code: 'certificate', name: 'Certificate'},
  {code: 'other', name: 'Other'}
] AS item
MERGE (d:DocumentType {code: item.code}) SET d.name = item.name;
