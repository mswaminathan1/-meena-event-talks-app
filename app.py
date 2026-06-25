import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Cache for releases to prevent constant external requests
cache = {
    "data": None,
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_updates_from_html(html_content):
    """
    Parses the CDATA HTML content from the RSS feed into structured sub-updates.
    Looks for <h3> tags (e.g., Feature, Breaking, Issue, Change, Announcement)
    and collects the subsequent elements until the next <h3> or end of string.
    """
    if not html_content:
        return []
    
    # Clean up whitespace and line breaks
    html_content = html_content.strip()
    
    # Find all <h3> sections: <h3>Type</h3>Content
    pattern = re.compile(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', re.DOTALL)
    matches = pattern.findall(html_content)
    
    updates = []
    for match in matches:
        update_type = match[0].strip()
        update_html = match[1].strip()
        
        # Clean HTML tags for tweet preview text
        # Convert links to text showing link title
        text_with_links = re.sub(r'<a\s+[^>]*href="([^"]+)"[^>]*>(.*?)</a>', r'\2 (\1)', update_html)
        clean_text = re.sub(r'<[^>]+>', '', text_with_links)
        clean_text = re.sub(r'\s+', ' ', clean_text).strip()
        
        # Unescape HTML entities
        import html
        clean_text = html.unescape(clean_text)
        
        updates.append({
            "type": update_type,
            "html": update_html,
            "text": clean_text
        })
        
    if not updates:
        # Fallback if no <h3> tags are found
        import html
        text_with_links = re.sub(r'<a\s+[^>]*href="([^"]+)"[^>]*>(.*?)</a>', r'\2 (\1)', html_content)
        clean_text = re.sub(r'<[^>]+>', '', text_with_links)
        clean_text = re.sub(r'\s+', ' ', clean_text).strip()
        clean_text = html.unescape(clean_text)
        updates.append({
            "type": "Update",
            "html": html_content,
            "text": clean_text
        })
        
    return updates

def fetch_and_parse_feed():
    try:
        # Request with a standard User-Agent to avoid potential blocking
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        
        # Handle Atom namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            title_node = entry.find('atom:title', ns)
            title = title_node.text.strip() if title_node is not None else "Unknown Date"
            
            updated_node = entry.find('atom:updated', ns)
            updated = updated_node.text.strip() if updated_node is not None else ""
            
            link_node = entry.find('atom:link', ns)
            link = ""
            if link_node is not None:
                link = link_node.attrib.get('href', '')
                
            content_node = entry.find('atom:content', ns)
            content_html = content_node.text if content_node is not None else ""
            
            # Parse individual updates inside the entry
            parsed_updates = parse_updates_from_html(content_html)
            
            entries.append({
                "title": title,
                "updated": updated,
                "link": link,
                "updates": parsed_updates
            })
            
        return entries, None
    except Exception as e:
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if force_refresh or cache["data"] is None:
        releases, error = fetch_and_parse_feed()
        if error:
            # Return cached data if available as a fallback, otherwise error
            if cache["data"] is not None:
                return jsonify({
                    "releases": cache["data"],
                    "error_fallback": error,
                    "cached": True
                })
            return jsonify({"error": error}), 500
        
        cache["data"] = releases
        return jsonify({
            "releases": releases,
            "cached": False
        })
        
    return jsonify({
        "releases": cache["data"],
        "cached": True
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
