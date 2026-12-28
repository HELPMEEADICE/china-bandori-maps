(function (global) {
  function getLocations() {
    return typeof module !== 'undefined' ? require('./locations.js') : BandoriLocations;
  }
  // 仅列出地图已细分的省、自治区，名称与对应城市的行政区全名一致。
  const capitals = {
    河北: '石家庄市', 山西: '太原市', 内蒙古: '呼和浩特市', 辽宁: '沈阳市',
    吉林: '长春市', 黑龙江: '哈尔滨市', 江苏: '南京市', 浙江: '杭州市',
    安徽: '合肥市', 福建: '福州市', 江西: '南昌市', 山东: '济南市',
    河南: '郑州市', 湖北: '武汉市', 湖南: '长沙市', 广东: '广州市',
    广西: '南宁市', 海南: '海口市', 四川: '成都市', 贵州: '贵阳市',
    云南: '昆明市', 西藏: '拉萨市', 陕西: '西安市', 甘肃: '兰州市',
    青海: '西宁市', 宁夏: '银川市', 新疆: '乌鲁木齐市'
  };

  // 地图数据已收录区县全名，这里另补少量常用简称。
  const aliases = {
    广州市: ['番禺', '南沙'],
    郑州市: ['新郑', '登封'],
    潍坊市: ['青州'],
    苏州市: ['昆山', '太仓', '张家港'],
    无锡市: ['宜兴'],
    金华市: ['义乌'],
    乐山市: ['峨眉山'],
    永州市: ['祁阳']
  };

  // 只在同一市内识别这些简称，避免把“南开大学”“河北工业大学”等按校名分区。
  const districtAliases = new Set([
    ...Object.values(aliases).flat(),
    '朝阳', '海淀', '丰台', '通州', '昌平', '顺义', '石景山', '门头沟',
    '闵行', '松江', '浦东', '徐汇', '虹口', '杨浦', '静安', '嘉定', '青浦',
    '津南', '武清', '西青', '北辰', '东丽', '滨海',
    '永川', '渝北', '渝中', '沙坪坝', '九龙坡', '北碚', '巴南', '万州', '涪陵', '江津', '合川',
    '越秀', '海珠', '荔湾', '天河', '增城', '从化'
  ]);
  const municipalityCodes = { bj: '11', tj: '12', sh: '31', cq: '50' };
  const starGroup = /^\s*★\s*[①-⑳]?\s*$/;

  function shortName(name) {
    return name.replace(/(?:朝鲜族|土家族|苗族|侗族|布依族|蒙古族?|藏族|羌族|彝族|白族|傣族|景颇族|傈僳族|哈尼族|壮族|回族|哈萨克|柯尔克孜|黎族)*(?:自治州|自治县|地区|林区|盟|市|县)$/, '');
  }

  function namePattern(words) {
    words.sort((a, b) => b.length - a.length);
    return new RegExp(words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  }

  function create(cities) {
    const locations = getLocations();
    const byProvince = new Map();
    for (const city of cities) {
      const { province, name } = city;
      if (!byProvince.has(province)) {
        byProvince.set(province, { codes: new Map(), names: new Map(), schools: new Map() });
      }
      const index = byProvince.get(province);
      index.codes.set(String(city.id), city);
      for (const word of [name, shortName(name), ...(city.districts || []), ...(aliases[name] || [])]) {
        index.names.set(word, city);
      }
      for (const school of locations.schools[city.id] || []) {
        for (const word of [school.name, ...(school.aliases || [])]) index.schools.set(word.toLowerCase(), name);
      }
    }

    for (const [province, index] of byProvince) {
      index.province = province;
    }

    return (row, provinceKey) => {
      const index = byProvince.get(provinceKey);
      if (!index || row.type === 'non-regional' || provinceKey === '海外') return null;

      // 结构化字段优先于文本。区县代码先精确匹配省直辖单位，再回退到上级地市。
      const code = String(row.city_adcode || row.adcode || row.district_adcode || row.district_code || '').trim();
      const supplied = String(row.city || row.city_name || '').trim();
      let cityByCode;
      if (code) {
        if (!/^\d{6}$/.test(code)) return null;
        cityByCode = index.codes.get(code) || index.codes.get(code.slice(0, 4) + '00');
        if (!cityByCode || !supplied) return cityByCode || null;
      }

      const district = String(row.district || row.district_name || '').trim();
      if (!supplied && index.names.has(district)) return index.names.get(district);
      let text = supplied || [row.name, row.raw_text, row.school, row.school_name].join('\n').toLowerCase().replace(/[ \t　]/g, '');
      if (!supplied && index.schools.size && (row.type === 'school' || /大学|学院/.test(text))) {
        // 按需编译校名正则；先替换校名，避免把中山大学按“中山”匹配到中山市。
        index.schoolPattern ??= namePattern([...index.schools.keys()]);
        text = text.replace(index.schoolPattern, word => index.schools.get(word));
      }

      // 省名也参与分词，避免“陕西安康”拼出“西安”。长地名优先，如“峨眉山市”不能拆出“眉山市”。
      index.pattern ??= namePattern([index.province, ...index.names.keys()]);
      let match = null;
      for (const word of text.match(index.pattern) || []) {
        // 吉林省的“吉林”只在显式城市字段中指代吉林市。
        if (word === provinceKey && supplied !== word) continue;
        const city = index.names.get(word);
        if ((match && match !== city) || (cityByCode && cityByCode !== city)) return null;
        match = city;
      }
      // 只把群名为 ★ 或 ★①、★② 等编号标记的地区群兜底归到省会或首府。
      if (!match && !supplied && row.type === 'region' && starGroup.test(row.name)) {
        return index.names.get(capitals[provinceKey]) || null;
      }
      return match || null;
    };
  }

  function createDistrictMatcher(districts) {
    const locations = getLocations();
    const byCity = new Map();
    for (const district of districts) {
      const { parentId, id, name } = district;
      if (!byCity.has(parentId)) byCity.set(parentId, { codes: new Map(), names: new Map() });
      const index = byCity.get(parentId);
      index.codes.set(String(id), district);
      index.names.set(name, district);
      const short = name.replace(/(?:新区|区|市)$/, '');
      if (districtAliases.has(short)) index.names.set(short, district);
    }
    return (row, parentId) => {
      const index = byCity.get(parentId);
      if (!index || row.type === 'non-regional') return null;
      index.pattern ??= namePattern([...index.names.keys()]);
      if (!index.schools) {
        index.schools = new Map();
        for (const school of locations.schools[parentId] || []) {
          for (const word of [school.name, ...(school.aliases || [])]) index.schools.set(word.toLowerCase(), school);
        }
        if (index.schools.size) index.schoolPattern = namePattern([...index.schools.keys()]);
      }

      // 市级代码仅限定范围，区级代码可以直接定位。不同来源的明确区县必须一致。
      let match = null;
      for (const value of [row.district_adcode || row.district_code, row.adcode, row.city_adcode]) {
        if (!value) continue;
        const code = String(value).trim();
        const district = index.codes.get(code);
        if (!district) {
          if (code === parentId || (/^\d{4}00$/.test(code) && code.slice(0, 2) === municipalityCodes[parentId])) continue;
          return null;
        }
        if (match && match !== district) return null;
        match = district;
      }

      const supplied = String(row.district || row.district_name || '').trim();
      const city = String(row.city || row.city_name || '').trim();
      const names = supplied.match(index.pattern) || [];
      if (supplied && !names.length) return null;
      names.push(...(city.match(index.pattern) || []));
      const schoolsFound = new Set();
      let text = '';
      if (!names.length && !match) {
        text = [row.name, row.raw_text, row.school, row.school_name, row.campus].join('\n')
          .toLowerCase().replace(/[ \t　]/g, '');
        // 先排除校名中的地名，再匹配明确写出的区县。长校名优先于其中的短校名。
        if (index.schoolPattern) {
          text = text.replace(index.schoolPattern, word => {
            schoolsFound.add(index.schools.get(word));
            return ' ';
          });
        }
        names.push(...(text.match(index.pattern) || []));
      }
      for (const name of names) {
        const district = index.names.get(name);
        if (match && match !== district) return null;
        match = district;
      }
      if (match) return match;
      if (schoolsFound.size > 1 || /(?:与|和|&|暨).{0,10}(?:大学|学院|科院|高校)/.test(text)) return null;
      if (schoolsFound.size === 1) {
        const [school] = schoolsFound;
        const campuses = school.campuses || {};
        if (school._campusPattern === undefined) {
          const words = Object.keys(campuses);
          school._campusPattern = words.length ? namePattern(words) : null;
        }
        const matches = school._campusPattern ? text.match(school._campusPattern) || [] : [];
        const targets = new Set(matches.map(name => campuses[name]));
        if (targets.size > 1) return null;
        if (targets.size === 1) return index.names.get(campuses[matches[0]]) || null;
        // 未知校区不能直接套用校本部地址。
        if (row.campus || /校区|校园/.test(text.replace(/主校区|本部校区/g, ''))) return null;
        return index.names.get(school.district) || null;
      }
      // 没有区县信息的全市地区群（含省会星标群）统一归在市政府驻地。
      if (row.type !== 'region' || /大学|学院|校区/.test(text)) return null;
      return index.names.get(locations.seats[parentId]) || null;
    };
  }

  const api = { create, shortName, createDistrictMatcher };
  if (typeof module !== 'undefined') module.exports = api;
  else global.CityMatcher = api;
})(globalThis);
