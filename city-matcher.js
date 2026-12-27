(function (global) {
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

  // 校群按教育部《全国高等学校名单》中的所在地推断，跨市校区可用 city 明确指定。
  // https://www.moe.gov.cn/jyb_xxgk/s5743/s5744/A03/202606/t20260618_1441074.html
  // 中国计量大学现代科技学院按学校公布的义乌校址归入金华。
  const schools = {
    廊坊市: ['北京中医药大学东方学院', '北中医东院', '北京中医东院'],
    鞍山市: ['辽宁科技大学'],
    长春市: ['吉林大学', '东北师范大学'],
    哈尔滨市: ['黑龙江大学', '东北林业大学', '东北农业大学', '哈师大'],
    大庆市: ['黑龙江八一农垦大学', '东北石油大学'],
    南京市: ['东南大学'],
    徐州市: ['中国矿业大学'],
    杭州市: ['浙江大学', '浙江中医药大学', '浙江科技大学', '浙江工业大学', '浙大城市学院'],
    金华市: ['浙江师范大学', '浙江师大', '中国计量大学现代科技学院'],
    合肥市: ['安徽医科大学', '中国科学技术大学'],
    福州市: ['福建船政交通职业学院'],
    济南市: ['山东大学'],
    青岛市: ['中国海洋大学'],
    武汉市: ['华中农业大学', 'hzau', '华中科技大学', '中南财经政法大学', '湖北工业大学', '湖北中医药大学', '湖中医', '湖北经济学院'],
    长沙市: ['湖南大学', '湖南工商大学', '中南林业科技大学', '湖南师范大学', '湖南师大'],
    广州市: ['广东工业大学', '暨南大学', '广东技术师范大学', '华南农业大学', '中山大学'],
    湛江市: ['岭南师范学院', '广东海洋大学'],
    南宁市: ['广西大学'],
    桂林市: ['广西师范大学'],
    成都市: ['四川大学', '电子科技大学', '西南交通大学', '西南财经大学', '西南石油大学', '四川师范大学', '西华大学'],
    雅安市: ['四川农业大学'],
    南充市: ['川北医学院', '西华师范大学'],
    达州市: ['四川文理学院'],
    德阳市: ['中国民用航空飞行学院'],
    泸州市: ['西南医科大学'],
    西安市: ['陕西师范大学'],
    咸阳市: ['陕西中医药大学']
  };

  function shortName(name) {
    return name.replace(/(?:朝鲜族|土家族|苗族|侗族|布依族|蒙古族?|藏族|羌族|彝族|白族|傣族|景颇族|傈僳族|哈尼族|壮族|回族|哈萨克|柯尔克孜|黎族)*(?:自治州|自治县|地区|林区|盟|市|县)$/, '');
  }

  function create(cities) {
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
      for (const school of schools[name] || []) index.schools.set(school, name);
    }

    for (const [province, index] of byProvince) {
      // 省名也参与分词，避免“陕西安康”拼出“西安”。长地名优先，如“峨眉山市”不能拆出“眉山市”。
      const words = [province, ...index.names.keys()].sort((a, b) => b.length - a.length);
      index.pattern = new RegExp(words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    }

    return (row, provinceKey) => {
      const index = byProvince.get(provinceKey);
      if (!index || row.type === 'non-regional' || provinceKey === '海外') return null;

      // 结构化字段优先于文本。区县代码先精确匹配省直辖单位，再回退到上级地市。
      const code = String(row.city_adcode || row.adcode || '').trim();
      const supplied = String(row.city || row.city_name || '').trim();
      let cityByCode;
      if (code) {
        if (!/^\d{6}$/.test(code)) return null;
        cityByCode = index.codes.get(code) || index.codes.get(code.slice(0, 4) + '00');
        if (!cityByCode || !supplied) return cityByCode || null;
      }

      let text = supplied || [row.name, row.raw_text].join('\n').toLowerCase().replace(/[ \t　]/g, '');
      if (!supplied && (row.type === 'school' || /大学|学院/.test(text))) {
        // 先替换校名，避免把中山大学按“中山”匹配到中山市。
        for (const [school, name] of index.schools) text = text.replaceAll(school, name);
      }

      let match = null;
      for (const word of text.match(index.pattern) || []) {
        // 吉林省的“吉林”只在显式城市字段中指代吉林市。
        if (word === provinceKey && supplied !== word) continue;
        const city = index.names.get(word);
        if ((match && match !== city) || (cityByCode && cityByCode !== city)) return null;
        match = city;
      }
      // 只把群名为 ★ 或 ★①、★② 等编号标记的地区群兜底归到省会或首府。
      if (!match && !supplied && row.type === 'region' && /^\s*★\s*[①-⑳]?\s*$/.test(row.name)) {
        return index.names.get(capitals[provinceKey]) || null;
      }
      return match || null;
    };
  }

  const api = { create, shortName };
  if (typeof module !== 'undefined') module.exports = api;
  else global.CityMatcher = api;
})(globalThis);
