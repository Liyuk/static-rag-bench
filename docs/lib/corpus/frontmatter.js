const HAN_CHAR_RE = /\p{Script=Han}/gu;
function stripQuotes(value) {
    const trimmed = value.trim();
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        const inner = trimmed.slice(1, -1);
        return trimmed[0] === '"'
            ? inner.replace(/\\(["\\])/g, '$1')
            : inner.replace(/''/g, "'");
    }
    return trimmed;
}
function parseScalar(raw) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === 'null' || trimmed === '~')
        return '';
    if (trimmed === 'true')
        return true;
    if (trimmed === 'false')
        return false;
    if (/^-?\d+(?:\.\d+)?$/.test(trimmed))
        return Number(trimmed);
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        const inner = trimmed.slice(1, -1).trim();
        if (!inner)
            return [];
        const items = [];
        let current = '';
        let quote = null;
        for (let i = 0; i < inner.length; i += 1) {
            const ch = inner[i];
            if (quote) {
                current += ch;
                if (ch === quote && inner[i - 1] !== '\\')
                    quote = null;
            }
            else if (ch === '"' || ch === "'") {
                quote = ch;
                current += ch;
            }
            else if (ch === ',') {
                const cleaned = stripQuotes(current);
                if (cleaned)
                    items.push(cleaned);
                current = '';
            }
            else {
                current += ch;
            }
        }
        const last = stripQuotes(current);
        if (last)
            items.push(last);
        return items;
    }
    return stripQuotes(trimmed);
}
function parseYamlFrontmatter(block) {
    const result = {};
    const lines = block.replace(/\r\n/g, '\n').split('\n');
    let activeKey = null;
    let activeContainer = null;
    for (const rawLine of lines) {
        if (!rawLine.trim() || rawLine.trim().startsWith('#'))
            continue;
        const indent = rawLine.length - rawLine.trimStart().length;
        const trimmed = rawLine.trim();
        if (indent > 0 && activeKey) {
            if (trimmed.startsWith('- ')) {
                const itemVal = parseScalar(trimmed.slice(2));
                if (!Array.isArray(result[activeKey])) {
                    result[activeKey] = [];
                }
                result[activeKey].push(itemVal);
                activeContainer = 'array';
                continue;
            }
            const nestedMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/);
            if (nestedMatch && activeContainer !== 'array') {
                const currentObj = result[activeKey] && typeof result[activeKey] === 'object' && !Array.isArray(result[activeKey])
                    ? result[activeKey]
                    : {};
                currentObj[nestedMatch[1]] = parseScalar(nestedMatch[2]);
                result[activeKey] = currentObj;
                activeContainer = 'object';
                continue;
            }
        }
        if (trimmed.startsWith('- ') && activeKey) {
            const itemVal = parseScalar(trimmed.slice(2));
            if (!Array.isArray(result[activeKey])) {
                result[activeKey] = [];
            }
            result[activeKey].push(itemVal);
            activeContainer = 'array';
            continue;
        }
        const match = trimmed.match(/^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/);
        if (!match)
            continue;
        const key = match[1];
        const rest = match[2] ?? '';
        activeKey = key;
        if (rest === '' || rest === '|' || rest === '>') {
            result[key] = '';
            activeContainer = null;
        }
        else {
            result[key] = parseScalar(rest);
            activeContainer = Array.isArray(result[key]) ? 'array' : null;
        }
    }
    return result;
}
function parseTomlFrontmatter(block) {
    const result = {};
    const lines = block.replace(/\r\n/g, '\n').split('\n');
    let buffer = '';
    for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('['))
            continue;
        buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
        const openBrackets = (buffer.match(/\[/g) ?? []).length;
        const closeBrackets = (buffer.match(/\]/g) ?? []).length;
        if (openBrackets > closeBrackets)
            continue;
        const match = buffer.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
        buffer = '';
        if (!match)
            continue;
        result[match[1]] = parseScalar(match[2]);
    }
    return result;
}
export function parseFrontmatter(raw) {
    const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    if (normalized.startsWith('---\n')) {
        const end = normalized.indexOf('\n---', 4);
        if (end !== -1) {
            const after = normalized.slice(end + 4);
            if (after === '' || after.startsWith('\n')) {
                const block = normalized.slice(4, end);
                return {
                    data: parseYamlFrontmatter(block),
                    body: after.replace(/^\n/, ''),
                    format: 'yaml',
                };
            }
        }
    }
    if (normalized.startsWith('+++\n')) {
        const end = normalized.indexOf('\n+++', 4);
        if (end !== -1) {
            const after = normalized.slice(end + 4);
            if (after === '' || after.startsWith('\n')) {
                const block = normalized.slice(4, end);
                return {
                    data: parseTomlFrontmatter(block),
                    body: after.replace(/^\n/, ''),
                    format: 'toml',
                };
            }
        }
    }
    if (normalized.startsWith('{\n')) {
        const end = normalized.indexOf('\n}\n', 2);
        if (end !== -1) {
            try {
                const block = normalized.slice(0, end + 2);
                const parsed = JSON.parse(block);
                return {
                    data: parsed,
                    body: normalized.slice(end + 3),
                    format: 'json',
                };
            }
            catch {
                // Fall through to plain markdown
            }
        }
    }
    return {
        data: {},
        body: normalized,
        format: 'none',
    };
}
export function detectFramework(parsed, filePath = '') {
    const data = parsed.data;
    if (parsed.format === 'toml' || parsed.format === 'json')
        return 'hugo';
    if ('sidebar_label' in data || 'sidebar_position' in data || 'displayed_sidebar' in data) {
        return 'docusaurus';
    }
    if ('outline' in data || 'head' in data || 'hero' in data && typeof data.hero === 'object' && 'actions' in data.hero) {
        return 'vitepress';
    }
    if ('translationStatus' in data ||
        'collection' in data ||
        'primaryQuery' in data ||
        /\/(?:zh|en)\.mdx?$/i.test(filePath)) {
        return 'astro';
    }
    return parsed.format === 'none' ? 'markdown' : 'astro';
}
export function detectLocale(data, filePath = '', textSample = '') {
    const rawLocale = String(data.locale ?? data.lang ?? data.language ?? '').trim().toLowerCase();
    if (rawLocale.startsWith('zh'))
        return 'zh-CN';
    if (rawLocale.startsWith('en'))
        return 'en';
    const normalizedPath = filePath.replace(/\\/g, '/').toLowerCase();
    if (/(?:^|\/)(?:zh|zh-cn)\.mdx?$|\.zh(?:-cn)?\.mdx?$|\/zh(?:-cn)?\//.test(normalizedPath)) {
        return 'zh-CN';
    }
    if (/(?:^|\/)en\.mdx?$|\.en\.mdx?$|\/en\//.test(normalizedPath)) {
        return 'en';
    }
    const trimmed = textSample.replace(/\s+/g, '');
    if (trimmed.length > 0) {
        const hanMatches = trimmed.match(HAN_CHAR_RE) ?? [];
        if (hanMatches.length / trimmed.length >= 0.12)
            return 'zh-CN';
    }
    return 'en';
}
export function extractFallbackTitle(body, filePath = 'untitled') {
    const headingMatch = body.match(/^\s*#\s+(.+?)\s*#*$/m);
    if (headingMatch?.[1])
        return headingMatch[1].trim();
    const base = filePath.split('/').pop() ?? 'untitled';
    return base.replace(/\.(en|zh(?:-cn)?)\.(md|mdx)$/i, '').replace(/\.(md|mdx)$/i, '');
}
export function deriveDocumentUrl(data, relativeFilePath, locale, framework) {
    const explicitUrl = typeof data.url === 'string' ? data.url.trim() : '';
    if (explicitUrl.startsWith('/')) {
        return explicitUrl.endsWith('/') ? explicitUrl : `${explicitUrl}/`;
    }
    let normalized = relativeFilePath
        .replace(/\\/g, '/')
        .replace(/^\/+/, '')
        .replace(/^(?:src\/content|content|docs)\//i, '')
        .replace(/\.(en|zh(?:-cn)?)\.(md|mdx)$/i, '')
        .replace(/\.(md|mdx)$/i, '')
        .replace(/(?:^|\/)(?:index|zh|en)$/i, '');
    if (typeof data.slug === 'string' && data.slug.trim()) {
        const slug = data.slug.trim().replace(/^\/+|\/+$/g, '');
        const parts = normalized.split('/').filter(Boolean);
        if (parts.length > 1) {
            normalized = `${parts.slice(0, -1).join('/')}/${slug}`;
        }
        else {
            normalized = slug;
        }
    }
    const cleanPath = normalized.replace(/^\/+|\/+$/g, '');
    if (framework === 'astro' && locale === 'en' && !cleanPath.startsWith('en/')) {
        return cleanPath ? `/en/${cleanPath}/` : '/en/';
    }
    return cleanPath ? `/${cleanPath}/` : '/';
}
export function stringListFromFrontmatter(value) {
    if (Array.isArray(value)) {
        return value
            .map((item) => {
            if (typeof item === 'string')
                return item.trim();
            if (item && typeof item === 'object' && 'label' in item) {
                return String(item.label ?? '').trim();
            }
            return '';
        })
            .filter(Boolean);
    }
    if (typeof value === 'string' && value.trim()) {
        return value
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean);
    }
    return [];
}
